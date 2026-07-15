// Package generation executes generation runs and persists deterministic artifacts.
package generation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	ruleBasedEngine = "rule-based"
	statusSuccess   = "success"
	statusFailed    = "failed"
	statusCancelled = "canceled"
)

var ErrRunCancelled = errors.New("generation run canceled")

// ptrStr safely dereferences a *string, returning "" for nil. Used because
// DiagramSet.Slug is nullable.
func ptrStr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// Orchestrator loads generation run inputs and persists deterministic artifacts.
type Orchestrator struct {
	db                        *gorm.DB
	cfg                       config.GenerationConfig
	llm                       CompletionProvider
	resolver                  RuntimeGenerationResolver
	paradigmReferenceResolver ParadigmReferenceResolver
	s3                        *s3client.Client
}

// RuntimeGenerationSelection describes the currently active generation runtime.
type RuntimeGenerationSelection struct {
	Provider   string
	Model      string
	Configured bool
}

// RuntimeGenerationResolver resolves provider/model defaults from a live store.
type RuntimeGenerationResolver interface {
	ResolveGeneration(ctx context.Context, requestedProvider, requestedModel string) (RuntimeGenerationSelection, error)
}

// ParadigmReferenceResolver resolves the current owner-scoped paradigm bodies
// at execution time so queued runs never generate from a stale request-time
// snapshot.
type ParadigmReferenceResolver interface {
	Resolve(context.Context, uuid.UUID, []paradigmreference.Reference) (paradigmreference.Result, error)
}

// NewOrchestrator creates a new generation orchestrator.
func NewOrchestrator(db *gorm.DB, cfg config.GenerationConfig, s3 *s3client.Client) *Orchestrator {
	return NewOrchestratorWithRuntime(db, cfg, NewDeepSeekClient(cfg), nil, s3)
}

// NewOrchestratorWithRuntime creates an orchestrator backed by a live provider.
func NewOrchestratorWithRuntime(db *gorm.DB, cfg config.GenerationConfig, llm CompletionProvider, resolver RuntimeGenerationResolver, s3 *s3client.Client) *Orchestrator {
	orchestrator := &Orchestrator{
		db:       db,
		cfg:      cfg,
		llm:      llm,
		resolver: resolver,
		s3:       s3,
	}
	if db != nil {
		orchestrator.paradigmReferenceResolver = paradigmreference.NewResolver(db)
	}
	return orchestrator
}

// WithParadigmReferenceResolver replaces the default DB-backed resolver. It is
// primarily useful at explicit composition boundaries and in focused tests.
func (o *Orchestrator) WithParadigmReferenceResolver(resolver ParadigmReferenceResolver) *Orchestrator {
	o.paradigmReferenceResolver = resolver
	return o
}

// ExecuteRun executes a claimed generation run and persists context + artifact state.
func (o *Orchestrator) ExecuteRun(ctx context.Context, runID uuid.UUID) (runErr error) {
	recorder := newWorkflowStepRecorder()
	contextPlan := map[string]any{}
	defer func() {
		if runErr == nil || errors.Is(runErr, ErrRunCancelled) {
			return
		}
		if persistErr := o.persistFailedRun(ctx, runID, recorder.BuildContextPlan(contextPlan), runErr); persistErr != nil {
			runErr = errors.Join(runErr, fmt.Errorf("persist failed run workflow state: %w", persistErr))
		}
	}()

	if err := o.ensureRunNotCancelled(ctx, runID); err != nil {
		return err
	}

	recorder.Start("prepare_context", "Prepare Context", nil)
	execData, err := o.loadExecutionData(ctx, runID)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}

	requestConfig, err := parseJSONMap(execData.Run.RequestConfig)
	if err != nil {
		err = fmt.Errorf("parse request config: %w", err)
		recorder.Fail(err, nil)
		return err
	}
	paradigmRefs, err := parseParadigmReferences(requestConfig)
	if err != nil {
		err = fmt.Errorf("parse paradigm references: %w", err)
		recorder.Fail(err, nil)
		return err
	}
	resolvedParadigms, err := o.resolveParadigmReferences(ctx, execData.Run.RequestedBy, paradigmRefs)
	if err != nil {
		err = fmt.Errorf("resolve paradigm references: %w", err)
		recorder.Fail(err, nil)
		return err
	}
	execData.ParadigmReferences = resolvedParadigms
	contextPlan["resolved_references"] = resolvedParadigms.ResolvedReferences

	selection, err := o.resolveExecutionSelection(ctx, execData.Run)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}

	insightSnapshot, insightVersion, err := o.loadInsightSnapshot(ctx, execData.Run.ProjectID, execData.SourceJob)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	recorder.Complete(map[string]any{
		"provider":                   selection.Provider,
		"model_name":                 selection.Model,
		"engine":                     selection.Engine,
		"insight_snapshot_version":   insightVersion,
		"insight_snapshot_available": insightSnapshot != nil,
	})

	recorder.Start("retrieve_evidence", "Retrieve Evidence", nil)
	evidence, err := buildEvidenceBundle(ctx, execData, insightSnapshot, o.s3)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	recorder.Complete(map[string]any{
		"candidate_hits": evidenceCandidateCount(evidence),
		"snippet_count":  evidenceSnippetCount(evidence),
		"enabled":        evidence != nil && !evidence.Empty(),
		"error":          evidenceError(evidence),
	})

	contextItems, builtContextPlan, err := buildContextItems(execData, requestConfig, insightSnapshot, insightVersion, evidence, selection)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	contextPlan = builtContextPlan

	recorder.Start("generate_artifact", "Generate Artifact", map[string]any{
		"provider": selection.Provider,
		"engine":   selection.Engine,
	})
	rendered, err := o.generateArtifact(ctx, execData, requestConfig, insightSnapshot, insightVersion, evidence, selection)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	recorder.Complete(map[string]any{
		"title":          rendered.Title,
		"content_length": len(strings.TrimSpace(rendered.Content)),
		"preview_length": len(strings.TrimSpace(rendered.PreviewText)),
		"deterministic":  selection.Deterministic,
	})

	recorder.Start("persist_artifact", "Persist Artifact", map[string]any{
		"context_item_count": len(contextItems),
	})
	parentArtifactID, artifactVersionNo, err := o.resolveArtifactLineage(ctx, execData.Run.ProjectID, requestConfig)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	renderedMetaJSON, err := marshalJSONString(rendered.Meta)
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	persistMeta := map[string]any{
		"context_item_count": len(contextItems),
		"artifact_version":   artifactVersionNo,
	}
	err = o.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var lockedRun models.GenerationRun
		if err := tx.
			Clauses(clause.Locking{Strength: "UPDATE"}).
			Select("id", "status").
			First(&lockedRun, "id = ?", execData.Run.ID).Error; err != nil {
			return err
		}
		if lockedRun.Status == statusCancelled {
			return ErrRunCancelled
		}

		for i := range contextItems {
			if err := tx.Create(&contextItems[i]).Error; err != nil {
				return err
			}
		}

		artifact := models.GenerationArtifact{
			GenerationRunID:  execData.Run.ID,
			ProjectID:        execData.Run.ProjectID,
			ArtifactType:     "markdown",
			Engine:           selection.Engine,
			Title:            rendered.Title,
			Summary:          rendered.Summary,
			Status:           "draft",
			InlineContent:    rendered.Content,
			RenderedMeta:     renderedMetaJSON,
			PreviewText:      rendered.PreviewText,
			VersionNo:        artifactVersionNo,
			ParentArtifactID: parentArtifactID,
			CreatedBy:        execData.Run.RequestedBy,
		}
		if err := tx.Create(&artifact).Error; err != nil {
			return err
		}

		now := time.Now().UTC()
		finalContextPlanJSON, err := marshalJSONString(recorder.PreviewCompletedContextPlan(contextPlan, persistMeta))
		if err != nil {
			return err
		}
		updates := map[string]any{
			"status":         statusSuccess,
			"completed_at":   &now,
			"error_message":  "",
			"context_plan":   finalContextPlanJSON,
			"model_provider": selection.Provider,
			"model_name":     selection.Model,
		}
		return tx.Model(&models.GenerationRun{}).
			Where("id = ?", execData.Run.ID).
			Updates(updates).Error
	})
	if err != nil {
		recorder.Fail(err, nil)
		return err
	}
	recorder.Complete(persistMeta)
	return nil
}

func (o *Orchestrator) persistFailedRun(ctx context.Context, runID uuid.UUID, contextPlan map[string]any, runErr error) error {
	contextPlanJSON, err := marshalJSONString(contextPlan)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	return o.db.WithContext(ctx).
		Model(&models.GenerationRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        statusFailed,
			"completed_at":  &now,
			"error_message": truncateString(strings.TrimSpace(runErr.Error()), 1000),
			"context_plan":  contextPlanJSON,
		}).Error
}

func (o *Orchestrator) resolveArtifactLineage(ctx context.Context, projectID uuid.UUID, requestConfig map[string]any) (*uuid.UUID, int, error) {
	rawParentID, ok := requestConfig["parent_artifact_id"]
	if !ok {
		return nil, 1, nil
	}

	parentIDText, ok := rawParentID.(string)
	if !ok || strings.TrimSpace(parentIDText) == "" {
		return nil, 1, nil
	}

	parentID, err := uuid.Parse(strings.TrimSpace(parentIDText))
	if err != nil {
		return nil, 0, fmt.Errorf("parse parent artifact id: %w", err)
	}

	var parent models.GenerationArtifact
	if err := o.db.WithContext(ctx).
		Select("id", "project_id", "version_no").
		First(&parent, "id = ?", parentID).Error; err != nil {
		return nil, 0, fmt.Errorf("load parent artifact: %w", err)
	}
	if parent.ProjectID != projectID {
		return nil, 0, errors.New("parent artifact does not belong to the generation project")
	}

	return &parentID, parent.VersionNo + 1, nil
}

func (o *Orchestrator) ensureRunNotCancelled(ctx context.Context, runID uuid.UUID) error {
	var run models.GenerationRun
	if err := o.db.WithContext(ctx).
		Select("id", "status").
		First(&run, "id = ?", runID).Error; err != nil {
		return err
	}
	if run.Status == statusCancelled {
		return ErrRunCancelled
	}
	return nil
}

// executionData carries everything a single generation run needs.
//
// task 202605191058: Template / TemplateVersion replaced by DiagramSet /
// DiagramSetVersion (templates → diagram-sets fusion finalization). The
// optional ReferenceDocuments slice carries D3 doc-as-context: documents
// attached to the run are appended to the LLM prompt as supplementary context,
// not as the prompt template itself.
type executionData struct {
	Run                models.GenerationRun
	Project            models.Project
	DiagramSet         models.DiagramSet
	Version            models.DiagramSetVersion
	SourceJob          models.Job
	ReferenceDocuments []models.Document
	ParadigmReferences paradigmreference.Result
}

func (o *Orchestrator) loadExecutionData(ctx context.Context, runID uuid.UUID) (*executionData, error) {
	var run models.GenerationRun
	err := o.db.WithContext(ctx).
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		First(&run, "id = ?", runID).Error
	if err != nil {
		return nil, err
	}

	if run.SourceJob == nil {
		return nil, errors.New("generation run missing source job")
	}

	var project models.Project
	if err := o.db.WithContext(ctx).First(&project, "id = ?", run.ProjectID).Error; err != nil {
		return nil, err
	}

	// Resolve D3 reference documents (best-effort: missing docs are silently
	// dropped — the run already committed so we don't want to fail it because
	// a document was deleted between create and execute).
	refDocs, err := loadReferenceDocumentsForRun(ctx, o.db, run.ReferenceDocumentIDs)
	if err != nil {
		return nil, err
	}

	return &executionData{
		Run:                run,
		Project:            project,
		DiagramSet:         run.DiagramSet,
		Version:            run.DiagramSetVersion,
		SourceJob:          *run.SourceJob,
		ReferenceDocuments: refDocs,
	}, nil
}

// loadReferenceDocumentsForRun parses the jsonb array of document UUIDs on a
// GenerationRun and loads each one. Missing documents are silently skipped.
func loadReferenceDocumentsForRun(ctx context.Context, db *gorm.DB, raw string) ([]models.Document, error) {
	if strings.TrimSpace(raw) == "" || raw == "[]" {
		return nil, nil
	}
	var ids []string
	if err := json.Unmarshal([]byte(raw), &ids); err != nil {
		return nil, fmt.Errorf("parse reference_document_ids: %w", err)
	}
	if len(ids) == 0 {
		return nil, nil
	}
	parsed := make([]uuid.UUID, 0, len(ids))
	for _, s := range ids {
		u, err := uuid.Parse(strings.TrimSpace(s))
		if err != nil {
			continue
		}
		parsed = append(parsed, u)
	}
	if len(parsed) == 0 {
		return nil, nil
	}
	var docs []models.Document
	if err := db.WithContext(ctx).Where("id IN ?", parsed).Find(&docs).Error; err != nil {
		return nil, fmt.Errorf("load reference documents: %w", err)
	}
	return docs, nil
}

func (o *Orchestrator) loadInsightSnapshot(ctx context.Context, projectID uuid.UUID, sourceJob models.Job) (*graphInsightsSnapshot, string, error) {
	if sourceJob.CompletedAt == nil {
		return nil, "", nil
	}

	version := sourceJob.CompletedAt.UTC().Format(time.RFC3339Nano)
	var snapshot models.GraphInsightSnapshot
	err := o.db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		First(&snapshot).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, version, nil
		}
		return nil, "", err
	}

	var parsed graphInsightsSnapshot
	if err := json.Unmarshal([]byte(snapshot.Payload), &parsed); err != nil {
		return nil, "", fmt.Errorf("decode graph insight snapshot: %w", err)
	}
	return &parsed, version, nil
}

func (o *Orchestrator) resolveExecutionSelection(ctx context.Context, run models.GenerationRun) (executionSelection, error) {
	requestedProvider := strings.TrimSpace(run.ModelProvider)
	requestedModel := strings.TrimSpace(run.ModelName)
	if strings.EqualFold(requestedProvider, "rule-based") {
		return deterministicSelection(requestedModel), nil
	}

	if o.resolver != nil {
		resolved, err := o.resolver.ResolveGeneration(ctx, requestedProvider, requestedModel)
		if err != nil {
			return executionSelection{}, err
		}
		if strings.EqualFold(resolved.Provider, "rule-based") {
			return deterministicSelection(resolved.Model), nil
		}
		if !resolved.Configured || o.llm == nil || !o.llm.Available() {
			return executionSelection{}, fmt.Errorf("generation provider %q is not configured", resolved.Provider)
		}
		return executionSelection{
			Provider:      resolved.Provider,
			Model:         resolved.Model,
			Engine:        resolved.Provider,
			Deterministic: false,
		}, nil
	}

	provider := o.cfg.ResolveProvider(requestedProvider)
	if provider == "rule-based" {
		return deterministicSelection(requestedModel), nil
	}
	model := requestedModel
	if model == "" {
		model = o.cfg.DefaultModelFor(provider)
	}
	if provider != "deepseek" {
		return executionSelection{}, fmt.Errorf("unsupported execution provider %q", provider)
	}
	if o.llm == nil || !o.llm.Available() {
		return executionSelection{}, errors.New("deepseek provider selected but no DeepSeek API key is configured")
	}
	return executionSelection{
		Provider:      provider,
		Model:         model,
		Engine:        provider,
		Deterministic: false,
	}, nil
}

func deterministicSelection(model string) executionSelection {
	model = strings.TrimSpace(model)
	if model == "" {
		model = "deterministic-markdown-v1"
	}
	return executionSelection{
		Provider:      "rule-based",
		Model:         model,
		Engine:        ruleBasedEngine,
		Deterministic: true,
	}
}

func (o *Orchestrator) generateArtifact(ctx context.Context, execData *executionData, requestConfig map[string]any, insights *graphInsightsSnapshot, insightVersion string, evidence *evidenceBundle, selection executionSelection) (*renderedArtifact, error) {
	if selection.Deterministic {
		if len(execData.ParadigmReferences.ResolvedReferences) > 0 {
			return nil, errors.New("paradigm references require an LLM-backed generation provider")
		}
		return renderDeterministicArtifact(execData, requestConfig, insights, insightVersion, evidence, selection)
	}

	systemPrompt, userPrompt, promptMeta, err := buildDeepSeekPrompts(execData, requestConfig, insights, insightVersion, evidence)
	if err != nil {
		return nil, err
	}

	completion, err := o.llm.Complete(ctx, CompletionRequest{
		Model:        selection.Model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return nil, err
	}

	title, summary := buildArtifactIdentity(execData, requestConfig, false)
	evidenceSnippetCount := 0
	evidenceEnabled := false
	if evidence != nil {
		evidenceSnippetCount = len(evidence.Snippets)
		evidenceEnabled = !evidence.Empty()
	}
	meta := map[string]any{
		"engine":                     selection.Engine,
		"deterministic":              false,
		"generation_mode":            execData.Run.Mode,
		"target_kind":                execData.Run.TargetKind,
		"output_language":            execData.Run.OutputLanguage,
		"diagram_set_id":             execData.DiagramSet.ID,
		"diagram_set_slug":           ptrStr(execData.DiagramSet.Slug),
		"diagram_set_engine":         execData.DiagramSet.Engine,
		"diagram_set_version_id":     execData.Version.ID,
		"diagram_set_version_no":     execData.Version.VersionNo,
		"reference_document_count":   len(execData.ReferenceDocuments),
		"source_job_id":              execData.SourceJob.ID,
		"source_fingerprint":         execData.Run.SourceFingerprint,
		"insight_snapshot_available": insights != nil,
		"insight_snapshot_version":   insightVersion,
		"retrieval_evidence_count":   evidenceSnippetCount,
		"retrieval_evidence_enabled": evidenceEnabled,
		"model_provider":             completion.Provider,
		"model_name":                 completion.Model,
		"finish_reason":              completion.FinishReason,
	}
	for key, value := range promptMeta {
		meta[key] = value
	}
	for key, value := range completion.Meta {
		meta[key] = value
	}

	return &renderedArtifact{
		Title:       title,
		Summary:     summary,
		Content:     strings.TrimSpace(completion.Content),
		PreviewText: truncateString(strings.TrimSpace(completion.Content), 280),
		Meta:        meta,
	}, nil
}

func parseJSONMap(raw string) (map[string]any, error) {
	if strings.TrimSpace(raw) == "" {
		return map[string]any{}, nil
	}

	var parsed map[string]any
	if err := json.Unmarshal([]byte(raw), &parsed); err != nil {
		return nil, err
	}
	if parsed == nil {
		return map[string]any{}, nil
	}
	return parsed, nil
}

func parseParadigmReferences(requestConfig map[string]any) ([]paradigmreference.Reference, error) {
	raw, ok := requestConfig["paradigm_references"]
	if !ok || raw == nil {
		return nil, nil
	}
	payload, err := json.Marshal(raw)
	if err != nil {
		return nil, err
	}
	var refs []paradigmreference.Reference
	if err := json.Unmarshal(payload, &refs); err != nil {
		return nil, err
	}
	return refs, nil
}

func (o *Orchestrator) resolveParadigmReferences(ctx context.Context, ownerID uuid.UUID, refs []paradigmreference.Reference) (paradigmreference.Result, error) {
	if len(refs) == 0 {
		return paradigmreference.Result{ResolvedReferences: []paradigmreference.ResolvedReference{}}, nil
	}
	if o.paradigmReferenceResolver == nil {
		return paradigmreference.Result{}, errors.New("paradigm reference resolver is not configured")
	}
	return o.paradigmReferenceResolver.Resolve(ctx, ownerID, refs)
}

func marshalJSONString(value any) (string, error) {
	payload, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return string(payload), nil
}

func truncateString(input string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	runes := []rune(strings.TrimSpace(input))
	if len(runes) <= maxRunes {
		return string(runes)
	}
	return strings.TrimSpace(string(runes[:maxRunes])) + "..."
}
