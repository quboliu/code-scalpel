package tools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// GenerationDeps holds shared dependencies for generation tools.
type GenerationDeps struct {
	DB    *gorm.DB
	S3    *s3client.Client
	LLM   generation.CompletionProvider
	Cfg   config.GenerationConfig
	Store SessionStore
}

// SessionStore is the subset of agent.SessionStore needed by generation tools.
type SessionStore interface {
	GetSession(id uuid.UUID) (*models.AgentSession, error)
	GetSteps(sessionID uuid.UUID) ([]models.AgentStep, error)
}

// --- LoadGraphInsightsTool ---

type LoadGraphInsightsTool struct{ Deps *GenerationDeps }

func (t *LoadGraphInsightsTool) Name() string { return "load_graph_insights" }
func (t *LoadGraphInsightsTool) Description() string {
	return "Load graph analysis insight snapshot for the project, including hot packages/files/functions, cross-package calls, and cyclic dependencies."
}
func (t *LoadGraphInsightsTool) IsReadOnly() bool             { return true }
func (t *LoadGraphInsightsTool) IsConcurrencySafe() bool      { return true }
func (t *LoadGraphInsightsTool) Category() agent.ToolCategory { return agent.ToolCategoryGeneration }

func (t *LoadGraphInsightsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
	}
}

func (t *LoadGraphInsightsTool) Validate(args map[string]any) error {
	if err := requireString(args, "project_id"); err != nil {
		return err
	}
	return requireString(args, "source_job_id")
}

func (t *LoadGraphInsightsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return nil, err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return nil, err
	}

	var sourceJob models.Job
	if err := t.Deps.DB.WithContext(ctx).First(&sourceJob, "id = ?", sourceJobID).Error; err != nil {
		return nil, fmt.Errorf("load source job: %w", err)
	}

	insights, version, err := generation.LoadInsightSnapshotFromDB(ctx, t.Deps.DB, projectID, sourceJob)
	if err != nil {
		return nil, err
	}

	result := map[string]any{"available": insights != nil, "version": version}
	if insights != nil {
		result["insights"] = insights
	}
	return result, nil
}

// --- RetrieveEvidenceTool ---

type RetrieveEvidenceTool struct{ Deps *GenerationDeps }

func (t *RetrieveEvidenceTool) Name() string { return "retrieve_evidence" }
func (t *RetrieveEvidenceTool) Description() string {
	return "Retrieve source code evidence snippets from the project archive based on graph insights hotspots."
}
func (t *RetrieveEvidenceTool) IsReadOnly() bool             { return true }
func (t *RetrieveEvidenceTool) IsConcurrencySafe() bool      { return true }
func (t *RetrieveEvidenceTool) Category() agent.ToolCategory { return agent.ToolCategoryGeneration }

func (t *RetrieveEvidenceTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
		{Name: "max_files", Type: "integer", Required: false, Description: "Max files to extract (default 4)"},
	}
}

func (t *RetrieveEvidenceTool) Validate(args map[string]any) error {
	if err := requireString(args, "project_id"); err != nil {
		return err
	}
	return requireString(args, "source_job_id")
}

func (t *RetrieveEvidenceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return nil, err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return nil, err
	}

	var project models.Project
	if err := t.Deps.DB.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, fmt.Errorf("load project: %w", err)
	}
	var sourceJob models.Job
	if err := t.Deps.DB.WithContext(ctx).First(&sourceJob, "id = ?", sourceJobID).Error; err != nil {
		return nil, fmt.Errorf("load source job: %w", err)
	}

	insights, _, err := generation.LoadInsightSnapshotFromDB(ctx, t.Deps.DB, projectID, sourceJob)
	if err != nil {
		return nil, err
	}

	execData := &generation.ExecutionData{Project: project, SourceJob: sourceJob}
	bundle, err := generation.ExportedBuildEvidenceBundle(ctx, execData, insights, t.Deps.S3)
	if err != nil {
		return nil, err
	}
	return bundle, nil
}

// --- GenerateWithTemplateTool ---

type GenerateWithTemplateTool struct {
	Deps        *GenerationDeps
	overrideLLM generation.CompletionProvider // set by Per-Tool LLM routing
}

// SetLLMProvider implements agent.LLMAwareTool.
// Accepts agent.CompletionProvider and unwraps to generation.CompletionProvider if possible.
func (t *GenerateWithTemplateTool) SetLLMProvider(provider agent.CompletionProvider, model string) {
	// Try ProviderUnwrapper first (agentLLMAdapter wraps generation.CompletionProvider)
	if unwrapper, ok := provider.(agent.ProviderUnwrapper); ok {
		if genProvider, ok := unwrapper.Unwrap().(generation.CompletionProvider); ok {
			t.overrideLLM = genProvider
			return
		}
	}
	// If the provider itself satisfies generation.CompletionProvider, use directly
	if genProvider, ok := any(provider).(generation.CompletionProvider); ok {
		t.overrideLLM = genProvider
	}
}

func (t *GenerateWithTemplateTool) Name() string { return "generate_with_template" }
func (t *GenerateWithTemplateTool) Description() string {
	return "Generate a document or diagram artifact using a template and gathered evidence/insights via LLM or deterministic rendering."
}
func (t *GenerateWithTemplateTool) IsReadOnly() bool             { return false }
func (t *GenerateWithTemplateTool) IsConcurrencySafe() bool      { return false }
func (t *GenerateWithTemplateTool) Category() agent.ToolCategory { return agent.ToolCategoryGeneration }

func (t *GenerateWithTemplateTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "diagram_set_id", Type: "string", Required: true, Description: "Diagram set UUID"},
		{Name: "diagram_set_version_id", Type: "string", Required: true, Description: "Diagram set version UUID"},
		{Name: "reference_document_ids", Type: "string", Required: false, Description: "Comma-separated reference document UUIDs (0-5)"},
		{Name: "goal", Type: "string", Required: true, Description: "Generation goal/prompt"},
		{Name: "output_language", Type: "string", Required: false, Description: "Output language: zh or en (default zh)"},
		{Name: "source_job_id", Type: "string", Required: true, Description: "Source analysis job UUID"},
	}
}

func (t *GenerateWithTemplateTool) Validate(args map[string]any) error {
	for _, key := range []string{"project_id", "diagram_set_id", "diagram_set_version_id", "goal", "source_job_id"} {
		if err := requireString(args, key); err != nil {
			return err
		}
	}
	return nil
}

func (t *GenerateWithTemplateTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return nil, err
	}
	diagramSetID, err := parseUUID(args, "diagram_set_id")
	if err != nil {
		return nil, err
	}
	diagramSetVersionID, err := parseUUID(args, "diagram_set_version_id")
	if err != nil {
		return nil, err
	}
	sourceJobID, err := parseUUID(args, "source_job_id")
	if err != nil {
		return nil, err
	}

	// task 202605191058 D3: optional reference document UUIDs (comma-separated)
	refDocIDs := parseCommaSeparatedUUIDs(getStringArg(args, "reference_document_ids"))

	goal := getStringArg(args, "goal")
	outputLanguage := getStringArg(args, "output_language")
	if outputLanguage == "" {
		outputLanguage = "zh"
	}

	execData, err := generation.LoadExecutionDataFromDB(ctx, t.Deps.DB, projectID, diagramSetID, diagramSetVersionID, sourceJobID, refDocIDs)
	if err != nil {
		return nil, err
	}

	execData.Run = models.GenerationRun{
		ProjectID:         projectID,
		Mode:              "document",
		TargetKind:        "diagram",
		OutputLanguage:    outputLanguage,
		SourceFingerprint: execData.SourceJob.CommitHash,
		RequestConfig:     fmt.Sprintf(`{"goal":%q}`, goal),
	}

	requestConfig := map[string]any{"goal": goal}
	insights, insightVersion, err := generation.LoadInsightSnapshotFromDB(ctx, t.Deps.DB, projectID, execData.SourceJob)
	if err != nil {
		return nil, err
	}

	var evidence *generation.EvidenceBundle
	bundle, bundleErr := generation.ExportedBuildEvidenceBundle(ctx, execData, insights, t.Deps.S3)
	if bundleErr == nil {
		evidence = bundle
	}

	selection, err := generation.ResolveExecutionSelectionFromConfig(&t.Deps.Cfg, "", "")
	if err != nil {
		return nil, err
	}

	var rendered *generation.RenderedArtifact
	if selection.Deterministic {
		rendered, err = generation.ExportedRenderDeterministicArtifact(execData, requestConfig, insights, insightVersion, evidence, selection)
	} else {
		systemPrompt, userPrompt, promptMeta, promptErr := generation.ExportedBuildDeepSeekPrompts(execData, requestConfig, insights, insightVersion, evidence)
		if promptErr != nil {
			return nil, promptErr
		}

		llm := t.Deps.LLM
		if t.overrideLLM != nil {
			llm = t.overrideLLM
			t.overrideLLM = nil // consume: one-shot per dispatchTool call
		}
		completion, completeErr := llm.Complete(ctx, generation.CompletionRequest{
			Model: selection.Model, SystemPrompt: systemPrompt, UserPrompt: userPrompt,
		})
		if completeErr != nil {
			return nil, completeErr
		}

		title, summary := generation.ExportedBuildArtifactIdentity(execData, requestConfig, false)
		meta := map[string]any{
			"engine": selection.Engine, "deterministic": false,
			"model_provider": completion.Provider, "model_name": completion.Model,
			"finish_reason": completion.FinishReason,
		}
		for k, v := range promptMeta {
			meta[k] = v
		}
		for k, v := range completion.Meta {
			meta[k] = v
		}

		rendered = &generation.RenderedArtifact{
			Title: title, Summary: summary,
			Content:     strings.TrimSpace(completion.Content),
			PreviewText: generation.ExportedTruncateString(strings.TrimSpace(completion.Content), 280),
			Meta:        meta,
		}
	}
	if err != nil {
		return nil, err
	}

	return map[string]any{
		"title": rendered.Title, "summary": rendered.Summary,
		"content": rendered.Content, "preview_text": rendered.PreviewText,
		"meta": rendered.Meta, "engine": selection.Engine,
		"provider": selection.Provider, "model": selection.Model,
	}, nil
}

// --- PersistArtifactTool ---

type PersistArtifactTool struct{ Deps *GenerationDeps }

func (t *PersistArtifactTool) Name() string { return "persist_artifact" }
func (t *PersistArtifactTool) Description() string {
	return "Save a generated artifact to the database with version lineage tracking."
}
func (t *PersistArtifactTool) IsReadOnly() bool             { return false }
func (t *PersistArtifactTool) IsConcurrencySafe() bool      { return false }
func (t *PersistArtifactTool) Category() agent.ToolCategory { return agent.ToolCategoryGeneration }

func (t *PersistArtifactTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "session_id", Type: "string", Required: true, Description: "Agent session UUID"},
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
	}
}

func (t *PersistArtifactTool) Validate(args map[string]any) error {
	if err := requireString(args, "session_id"); err != nil {
		return err
	}
	return requireString(args, "project_id")
}

func (t *PersistArtifactTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	sessionID, err := parseUUID(args, "session_id")
	if err != nil {
		return nil, err
	}
	projectID, err := parseUUID(args, "project_id")
	if err != nil {
		return nil, err
	}

	session, err := t.Deps.Store.GetSession(sessionID)
	if err != nil {
		return nil, fmt.Errorf("load session: %w", err)
	}

	steps, err := t.Deps.Store.GetSteps(sessionID)
	if err != nil {
		return nil, fmt.Errorf("load steps: %w", err)
	}

	var generatedOutput map[string]any
	for i := len(steps) - 1; i >= 0; i-- {
		if steps[i].ToolName == "generate_with_template" && steps[i].Status == "success" {
			if err := json.Unmarshal([]byte(steps[i].ToolOutput), &generatedOutput); err != nil {
				return nil, fmt.Errorf("parse generate output: %w", err)
			}
			break
		}
	}
	if generatedOutput == nil {
		return nil, errors.New("no successful generate_with_template step found in session history")
	}

	title := getStringFromMap(generatedOutput, "title")
	summary := getStringFromMap(generatedOutput, "summary")
	content := getStringFromMap(generatedOutput, "content")
	previewText := getStringFromMap(generatedOutput, "preview_text")
	engine := getStringFromMap(generatedOutput, "engine")

	renderedMetaJSON := "{}"
	if meta, ok := generatedOutput["meta"]; ok {
		b, _ := json.Marshal(meta)
		renderedMetaJSON = string(b)
	}

	var parentArtifactIDStr string
	var inputParsed map[string]any
	if session.Input != "" {
		_ = json.Unmarshal([]byte(session.Input), &inputParsed)
		if pid, ok := inputParsed["parent_artifact_id"].(string); ok {
			parentArtifactIDStr = pid
		}
	}

	parentArtifactID, artifactVersionNo, err := generation.ResolveArtifactLineageFromDB(ctx, t.Deps.DB, projectID, parentArtifactIDStr)
	if err != nil {
		return nil, err
	}

	var artifactID uuid.UUID
	err = t.Deps.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		artifact := models.GenerationArtifact{
			GenerationRunID: uuid.Nil, SessionID: &sessionID, ProjectID: projectID,
			ArtifactType: "markdown", Engine: engine, Title: title, Summary: summary,
			Status: "draft", InlineContent: content, RenderedMeta: renderedMetaJSON,
			PreviewText: previewText, VersionNo: artifactVersionNo,
			ParentArtifactID: parentArtifactID, CreatedBy: session.UserID,
		}
		if err := tx.Create(&artifact).Error; err != nil {
			return err
		}
		artifactID = artifact.ID
		return tx.Model(&models.AgentSession{}).Where("id = ?", sessionID).
			Updates(map[string]any{"artifact_id": artifactID}).Error
	})
	if err != nil {
		return nil, err
	}

	return map[string]any{
		"artifact_id": artifactID.String(), "version_no": artifactVersionNo,
		"title": title, "status": "draft",
	}, nil
}
