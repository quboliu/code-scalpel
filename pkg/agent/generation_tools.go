package agent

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
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// generationToolNames lists all generation-specific tools.
var generationToolNames = map[string]bool{
	"load_graph_insights":    true,
	"retrieve_evidence":      true,
	"generate_with_template": true,
	"persist_artifact":       true,
}

// GenerationToolExecutor provides generation pipeline steps as agent tools.
type GenerationToolExecutor struct {
	db       *gorm.DB
	s3       *s3client.Client
	llm      generation.CompletionProvider
	cfg      config.GenerationConfig
	store    *SessionStore
}

// NewGenerationToolExecutor creates a new generation tool executor.
func NewGenerationToolExecutor(db *gorm.DB, s3 *s3client.Client, llm generation.CompletionProvider, cfg config.GenerationConfig, store *SessionStore) *GenerationToolExecutor {
	return &GenerationToolExecutor{
		db:    db,
		s3:    s3,
		llm:   llm,
		cfg:   cfg,
		store: store,
	}
}

// HasTool returns true if the tool name is a generation tool.
func (g *GenerationToolExecutor) HasTool(name string) bool {
	return generationToolNames[name]
}

// ListToolInfos returns tool descriptions for generation tools.
func (g *GenerationToolExecutor) ListToolInfos() []ToolInfo {
	return []ToolInfo{
		{
			Name:        "load_graph_insights",
			Description: "Load graph analysis insight snapshot for the project, including hot packages/files/functions, cross-package calls, and cyclic dependencies.",
			Args: []ToolArgInfo{
				{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
				{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
			},
		},
		{
			Name:        "retrieve_evidence",
			Description: "Retrieve source code evidence snippets from the project archive based on graph insights hotspots.",
			Args: []ToolArgInfo{
				{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
				{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
				{Name: "max_files", Type: "int", Required: false, Description: "Max files to extract (default 4)"},
			},
		},
		{
			Name:        "generate_with_template",
			Description: "Generate a document or diagram artifact using a diagram-set template + optional reference documents and gathered evidence/insights via LLM or deterministic rendering.",
			Args: []ToolArgInfo{
				{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
				{Name: "diagram_set_id", Type: "string", Required: true, Description: "DiagramSet UUID (replaces legacy template_id)"},
				{Name: "diagram_set_version_id", Type: "string", Required: true, Description: "DiagramSet version UUID"},
				{Name: "reference_document_ids", Type: "string", Required: false, Description: "Comma-separated Document UUIDs to attach as supplementary context (D3, max 5)"},
				{Name: "goal", Type: "string", Required: true, Description: "Generation goal/prompt"},
				{Name: "output_language", Type: "string", Required: false, Description: "Output language: zh or en (default zh)"},
				{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
			},
		},
		{
			Name:        "persist_artifact",
			Description: "Save a generated artifact to the database with version lineage tracking.",
			Args: []ToolArgInfo{
				{Name: "session_id", Type: "string", Required: true, Description: "Agent session UUID"},
				{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
			},
		},
	}
}

// Execute runs a generation tool and returns JSON output.
func (g *GenerationToolExecutor) Execute(ctx context.Context, toolName, argsJSON string) (string, error) {
	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return "", fmt.Errorf("parse args: %w", err)
	}

	switch toolName {
	case "load_graph_insights":
		return g.execLoadGraphInsights(ctx, args)
	case "retrieve_evidence":
		return g.execRetrieveEvidence(ctx, args)
	case "generate_with_template":
		return g.execGenerateWithTemplate(ctx, args)
	case "persist_artifact":
		return g.execPersistArtifact(ctx, args)
	default:
		return "", fmt.Errorf("unknown generation tool: %s", toolName)
	}
}

func (g *GenerationToolExecutor) execLoadGraphInsights(ctx context.Context, args map[string]any) (string, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return "", err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return "", err
	}

	var sourceJob models.Job
	if err := g.db.WithContext(ctx).First(&sourceJob, "id = ?", sourceJobID).Error; err != nil {
		return "", fmt.Errorf("load source job: %w", err)
	}

	insights, version, err := generation.LoadInsightSnapshotFromDB(ctx, g.db, projectID, sourceJob)
	if err != nil {
		return "", err
	}

	result := map[string]any{
		"available": insights != nil,
		"version":   version,
	}
	if insights != nil {
		result["insights"] = insights
	}

	return marshalJSON(result), nil
}

func (g *GenerationToolExecutor) execRetrieveEvidence(ctx context.Context, args map[string]any) (string, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return "", err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return "", err
	}

	// Load project and source job for execution data
	var project models.Project
	if err := g.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return "", fmt.Errorf("load project: %w", err)
	}
	var sourceJob models.Job
	if err := g.db.WithContext(ctx).First(&sourceJob, "id = ?", sourceJobID).Error; err != nil {
		return "", fmt.Errorf("load source job: %w", err)
	}

	// Load insights for evidence ranking
	insights, _, err := generation.LoadInsightSnapshotFromDB(ctx, g.db, projectID, sourceJob)
	if err != nil {
		return "", err
	}

	// Build minimal execution data for evidence bundle
	execData := &generation.ExecutionData{
		Project:   project,
		SourceJob: sourceJob,
	}

	bundle, err := generation.ExportedBuildEvidenceBundle(ctx, execData, insights, g.s3)
	if err != nil {
		return "", err
	}

	return marshalJSON(bundle), nil
}

func (g *GenerationToolExecutor) execGenerateWithTemplate(ctx context.Context, args map[string]any) (string, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return "", err
	}
	diagramSetID, err := parseUUID(args, "diagram_set_id")
	if err != nil {
		return "", err
	}
	diagramSetVersionID, err := parseUUID(args, "diagram_set_version_id")
	if err != nil {
		return "", err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return "", err
	}

	// D3 reference document ids — comma-separated string in args
	refDocIDs := parseCommaSeparatedUUIDs(getStringArg(args, "reference_document_ids"))

	goal := getStringArg(args, "goal")
	outputLanguage := getStringArg(args, "output_language")
	if outputLanguage == "" {
		outputLanguage = "zh"
	}

	// Load execution data
	execData, err := generation.LoadExecutionDataFromDB(ctx, g.db, projectID, diagramSetID, diagramSetVersionID, sourceJobID, refDocIDs)
	if err != nil {
		return "", err
	}

	// Synthesize a virtual GenerationRun for prompt/renderer compatibility.
	// DiagramSet has no Kind field — it's always "diagram" in the new world.
	execData.Run = models.GenerationRun{
		ProjectID:         projectID,
		Mode:              "document",
		TargetKind:        "diagram",
		OutputLanguage:    outputLanguage,
		SourceFingerprint: execData.SourceJob.CommitHash,
		RequestConfig:     fmt.Sprintf(`{"goal":%q}`, goal),
	}

	requestConfig := map[string]any{"goal": goal}

	// Load insights
	insights, insightVersion, err := generation.LoadInsightSnapshotFromDB(ctx, g.db, projectID, execData.SourceJob)
	if err != nil {
		return "", err
	}

	// Load evidence from prior steps (if available in session context)
	var evidence *generation.EvidenceBundle
	bundle, bundleErr := generation.ExportedBuildEvidenceBundle(ctx, execData, insights, g.s3)
	if bundleErr == nil {
		evidence = bundle
	}

	// Resolve execution selection
	selection, err := generation.ResolveExecutionSelectionFromConfig(&g.cfg, "", "")
	if err != nil {
		return "", err
	}

	// Generate artifact
	var rendered *generation.RenderedArtifact
	if selection.Deterministic {
		rendered, err = generation.ExportedRenderDeterministicArtifact(execData, requestConfig, insights, insightVersion, evidence, selection)
	} else {
		systemPrompt, userPrompt, promptMeta, promptErr := generation.ExportedBuildDeepSeekPrompts(execData, requestConfig, insights, insightVersion, evidence)
		if promptErr != nil {
			return "", promptErr
		}

		completion, completeErr := g.llm.Complete(ctx, generation.CompletionRequest{
			Model:        selection.Model,
			SystemPrompt: systemPrompt,
			UserPrompt:   userPrompt,
		})
		if completeErr != nil {
			return "", completeErr
		}

		title, summary := generation.ExportedBuildArtifactIdentity(execData, requestConfig, false)
		meta := map[string]any{
			"engine":        selection.Engine,
			"deterministic": false,
			"model_provider": completion.Provider,
			"model_name":     completion.Model,
			"finish_reason":  completion.FinishReason,
		}
		for k, v := range promptMeta {
			meta[k] = v
		}
		for k, v := range completion.Meta {
			meta[k] = v
		}

		rendered = &generation.RenderedArtifact{
			Title:       title,
			Summary:     summary,
			Content:     strings.TrimSpace(completion.Content),
			PreviewText: generation.ExportedTruncateString(strings.TrimSpace(completion.Content), 280),
			Meta:        meta,
		}
	}
	if err != nil {
		return "", err
	}

	// Store rendered result in a transient format for persist_artifact to consume
	result := map[string]any{
		"title":        rendered.Title,
		"summary":      rendered.Summary,
		"content":      rendered.Content,
		"preview_text": rendered.PreviewText,
		"meta":         rendered.Meta,
		"engine":       selection.Engine,
		"provider":     selection.Provider,
		"model":        selection.Model,
	}
	return marshalJSON(result), nil
}

func (g *GenerationToolExecutor) execPersistArtifact(ctx context.Context, args map[string]any) (string, error) {
	sessionID, err := parseUUID(args, "session_id")
	if err != nil {
		return "", err
	}
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return "", err
	}

	// Load session to get user info and card deck config
	session, err := g.store.GetSession(sessionID)
	if err != nil {
		return "", fmt.Errorf("load session: %w", err)
	}

	// Get rendered artifact from the prior generate_with_template step
	steps, err := g.store.GetSteps(sessionID)
	if err != nil {
		return "", fmt.Errorf("load steps: %w", err)
	}

	var generatedOutput map[string]any
	for i := len(steps) - 1; i >= 0; i-- {
		if steps[i].ToolName == "generate_with_template" && steps[i].Status == "success" {
			if err := json.Unmarshal([]byte(steps[i].ToolOutput), &generatedOutput); err != nil {
				return "", fmt.Errorf("parse generate output: %w", err)
			}
			break
		}
	}
	if generatedOutput == nil {
		return "", errors.New("no successful generate_with_template step found in session history")
	}

	title := getStringFromMap(generatedOutput, "title")
	summary := getStringFromMap(generatedOutput, "summary")
	content := getStringFromMap(generatedOutput, "content")
	previewText := getStringFromMap(generatedOutput, "preview_text")
	engine := getStringFromMap(generatedOutput, "engine")

	// Parse rendered meta
	renderedMetaJSON := "{}"
	if meta, ok := generatedOutput["meta"]; ok {
		b, _ := json.Marshal(meta)
		renderedMetaJSON = string(b)
	}

	// Resolve artifact lineage from session input
	var parentArtifactIDStr string
	var inputParsed map[string]any
	if session.Input != "" {
		_ = json.Unmarshal([]byte(session.Input), &inputParsed)
		if pid, ok := inputParsed["parent_artifact_id"].(string); ok {
			parentArtifactIDStr = pid
		}
	}

	parentArtifactID, artifactVersionNo, err := generation.ResolveArtifactLineageFromDB(ctx, g.db, projectID, parentArtifactIDStr)
	if err != nil {
		return "", err
	}

	// Persist in transaction
	var artifactID uuid.UUID
	err = g.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Also persist context items if we have them
		// (For now, we store basic context)

		artifact := models.GenerationArtifact{
			GenerationRunID:  uuid.Nil, // No GenerationRun in card deck flow
			SessionID:        &sessionID,
			ProjectID:        projectID,
			ArtifactType:     "markdown",
			Engine:           engine,
			Title:            title,
			Summary:          summary,
			Status:           "draft",
			InlineContent:    content,
			RenderedMeta:     renderedMetaJSON,
			PreviewText:      previewText,
			VersionNo:        artifactVersionNo,
			ParentArtifactID: parentArtifactID,
			CreatedBy:        session.UserID,
		}
		if err := tx.Create(&artifact).Error; err != nil {
			return err
		}
		artifactID = artifact.ID

		// Update session with artifact reference
		return tx.Model(&models.AgentSession{}).
			Where("id = ?", sessionID).
			Updates(map[string]any{
				"artifact_id": artifactID,
			}).Error
	})
	if err != nil {
		return "", err
	}

	result := map[string]any{
		"artifact_id": artifactID.String(),
		"version_no":  artifactVersionNo,
		"title":       title,
		"status":      "draft",
	}
	return marshalJSON(result), nil
}

// --- Helpers ---

func parseUUID(args map[string]any, key string) (uuid.UUID, error) {
	raw, ok := args[key]
	if !ok {
		return uuid.Nil, fmt.Errorf("missing required arg: %s", key)
	}
	str, ok := raw.(string)
	if !ok {
		return uuid.Nil, fmt.Errorf("arg %s must be a string", key)
	}
	id, err := uuid.Parse(str)
	if err != nil {
		return uuid.Nil, fmt.Errorf("invalid UUID for %s: %w", key, err)
	}
	return id, nil
}

// parseCommaSeparatedUUIDs splits a comma-separated string of UUIDs and
// returns those that parse cleanly. Empty input and invalid entries yield
// an empty slice (silent) — caller should validate count separately.
//
// task 202605191058 D3: helper for reference_document_ids tool arg.
func parseCommaSeparatedUUIDs(raw string) []uuid.UUID {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]uuid.UUID, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed == "" {
			continue
		}
		id, err := uuid.Parse(trimmed)
		if err != nil {
			continue
		}
		out = append(out, id)
	}
	return out
}

func getStringArg(args map[string]any, key string) string {
	if v, ok := args[key]; ok {
		if s, ok := v.(string); ok {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

func getStringFromMap(m map[string]any, key string) string {
	if v, ok := m[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

// Ensure GenerationRunID is not zero for DB constraint
func init() {
	// The generation_artifacts table has generation_run_id NOT NULL.
	// For card deck flow, we use uuid.Nil as a sentinel.
	// This will be cleaned up when we drop the GenerationRun dependency.
	_ = uuid.Nil
}

// unused import guard
var _ = clause.Locking{}
var _ = time.Now
