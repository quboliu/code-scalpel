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
)

const (
	ruleBasedEngine = "rule-based"
	statusSuccess   = "success"
	statusFailed    = "failed"
	statusCancelled = "cancelled"
)

var ErrRunCancelled = errors.New("generation run cancelled")

// Orchestrator loads generation run inputs and persists deterministic artifacts.
type Orchestrator struct {
	db       *gorm.DB
	cfg      config.GenerationConfig
	deepseek CompletionProvider
}

// NewOrchestrator creates a new generation orchestrator.
func NewOrchestrator(db *gorm.DB, cfg config.GenerationConfig) *Orchestrator {
	return &Orchestrator{
		db:       db,
		cfg:      cfg,
		deepseek: NewDeepSeekClient(cfg),
	}
}

// ExecuteRun executes a claimed generation run and persists context + artifact state.
func (o *Orchestrator) ExecuteRun(ctx context.Context, runID uuid.UUID) error {
	if err := o.ensureRunNotCancelled(ctx, runID); err != nil {
		return err
	}

	execData, err := o.loadExecutionData(ctx, runID)
	if err != nil {
		return err
	}

	requestConfig, err := parseJSONMap(execData.Run.RequestConfig)
	if err != nil {
		return fmt.Errorf("parse request config: %w", err)
	}

	selection, err := o.resolveExecutionSelection(execData.Run)
	if err != nil {
		return err
	}

	insightSnapshot, insightVersion, err := o.loadInsightSnapshot(ctx, execData.Run.ProjectID, execData.SourceJob)
	if err != nil {
		return err
	}

	contextItems, contextPlan, err := buildContextItems(execData, requestConfig, insightSnapshot, insightVersion, selection)
	if err != nil {
		return err
	}

	rendered, err := o.generateArtifact(ctx, execData, requestConfig, insightSnapshot, insightVersion, selection)
	if err != nil {
		return err
	}

	contextPlanJSON, err := marshalJSONString(contextPlan)
	if err != nil {
		return err
	}
	renderedMetaJSON, err := marshalJSONString(rendered.Meta)
	if err != nil {
		return err
	}

	return o.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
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

		for _, item := range contextItems {
			if err := tx.Create(&item).Error; err != nil {
				return err
			}
		}

		artifact := models.GenerationArtifact{
			GenerationRunID: execData.Run.ID,
			ProjectID:       execData.Run.ProjectID,
			ArtifactType:    "markdown",
			Engine:          selection.Engine,
			Title:           rendered.Title,
			Summary:         rendered.Summary,
			Status:          "draft",
			InlineContent:   rendered.Content,
			RenderedMeta:    renderedMetaJSON,
			PreviewText:     rendered.PreviewText,
			VersionNo:       1,
			CreatedBy:       execData.Run.RequestedBy,
		}
		if err := tx.Create(&artifact).Error; err != nil {
			return err
		}

		now := time.Now().UTC()
		updates := map[string]any{
			"status":         statusSuccess,
			"completed_at":   &now,
			"error_message":  "",
			"context_plan":   contextPlanJSON,
			"model_provider": selection.Provider,
			"model_name":     selection.Model,
		}
		return tx.Model(&models.GenerationRun{}).
			Where("id = ?", execData.Run.ID).
			Updates(updates).Error
	})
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

type executionData struct {
	Run       models.GenerationRun
	Project   models.Project
	Template  models.Template
	Version   models.TemplateVersion
	SourceJob models.Job
}

func (o *Orchestrator) loadExecutionData(ctx context.Context, runID uuid.UUID) (*executionData, error) {
	var run models.GenerationRun
	err := o.db.WithContext(ctx).
		Preload("Template").
		Preload("TemplateVersion").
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

	return &executionData{
		Run:       run,
		Project:   project,
		Template:  run.Template,
		Version:   run.TemplateVersion,
		SourceJob: *run.SourceJob,
	}, nil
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

func (o *Orchestrator) resolveExecutionSelection(run models.GenerationRun) (executionSelection, error) {
	provider := o.cfg.ResolveProvider(run.ModelProvider)
	model := strings.TrimSpace(run.ModelName)
	if model == "" {
		model = o.cfg.DefaultModelFor(provider)
	}

	switch provider {
	case "deepseek":
		if o.deepseek == nil || !o.deepseek.Available() {
			return executionSelection{}, errors.New("deepseek provider selected but no DeepSeek API key is configured")
		}
		return executionSelection{
			Provider:      provider,
			Model:         model,
			Engine:        provider,
			Deterministic: false,
		}, nil
	case "rule-based":
		if model == "" {
			model = "deterministic-markdown-v1"
		}
		return executionSelection{
			Provider:      provider,
			Model:         model,
			Engine:        ruleBasedEngine,
			Deterministic: true,
		}, nil
	default:
		return executionSelection{}, fmt.Errorf("unsupported execution provider %q", provider)
	}
}

func (o *Orchestrator) generateArtifact(ctx context.Context, execData *executionData, requestConfig map[string]any, insights *graphInsightsSnapshot, insightVersion string, selection executionSelection) (*renderedArtifact, error) {
	if selection.Deterministic {
		return renderDeterministicArtifact(execData, requestConfig, insights, insightVersion, selection)
	}

	systemPrompt, userPrompt, promptMeta, err := buildDeepSeekPrompts(execData, requestConfig, insights, insightVersion)
	if err != nil {
		return nil, err
	}

	completion, err := o.deepseek.Complete(ctx, CompletionRequest{
		Model:        selection.Model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return nil, err
	}

	title, summary := buildArtifactIdentity(execData, requestConfig, false)
	meta := map[string]any{
		"engine":                     selection.Engine,
		"deterministic":              false,
		"generation_mode":            execData.Run.Mode,
		"target_kind":                execData.Run.TargetKind,
		"output_language":            execData.Run.OutputLanguage,
		"template_id":                execData.Template.ID,
		"template_slug":              execData.Template.Slug,
		"template_engine":            execData.Template.Engine,
		"template_version_id":        execData.Version.ID,
		"template_version_no":        execData.Version.VersionNo,
		"source_job_id":              execData.SourceJob.ID,
		"source_fingerprint":         execData.Run.SourceFingerprint,
		"insight_snapshot_available": insights != nil,
		"insight_snapshot_version":   insightVersion,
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
