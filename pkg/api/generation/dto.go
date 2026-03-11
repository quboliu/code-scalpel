// Package generation provides generation run handlers and services.
package generation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateGenerationRunRequest represents a request to create a generation run.
type CreateGenerationRunRequest struct {
	Mode              string          `json:"mode" binding:"required,oneof=document diagram"`
	TargetKind        string          `json:"target_kind" binding:"required,min=1,max=64"`
	TemplateID        string          `json:"template_id" binding:"required,uuid"`
	TemplateVersionID string          `json:"template_version_id" binding:"required,uuid"`
	SourceJobID       *string         `json:"source_job_id" binding:"omitempty,uuid"`
	OutputLanguage    string          `json:"output_language" binding:"omitempty,oneof=zh en"`
	ModelProvider     string          `json:"model_provider" binding:"omitempty,max=64"`
	ModelName         string          `json:"model_name" binding:"omitempty,max=128"`
	RequestConfig     json.RawMessage `json:"request_config"`
}

// GenerationRunResponse represents a generation run in API responses.
type GenerationRunResponse struct {
	ID                string                      `json:"id"`
	ProjectID         string                      `json:"project_id"`
	RequestedBy       string                      `json:"requested_by"`
	Mode              string                      `json:"mode"`
	TargetKind        string                      `json:"target_kind"`
	Status            string                      `json:"status"`
	TemplateID        string                      `json:"template_id"`
	TemplateVersionID string                      `json:"template_version_id"`
	SourceJobID       *string                     `json:"source_job_id,omitempty"`
	SourceFingerprint string                      `json:"source_fingerprint"`
	ModelProvider     string                      `json:"model_provider,omitempty"`
	ModelName         string                      `json:"model_name,omitempty"`
	OutputLanguage    string                      `json:"output_language"`
	RequestConfig     json.RawMessage             `json:"request_config"`
	ContextPlan       json.RawMessage             `json:"context_plan"`
	ErrorMessage      string                      `json:"error_message,omitempty"`
	StartedAt         *string                     `json:"started_at,omitempty"`
	CompletedAt       *string                     `json:"completed_at,omitempty"`
	CreatedAt         string                      `json:"created_at"`
	UpdatedAt         string                      `json:"updated_at"`
	Template          *GenerationTemplateSummary  `json:"template,omitempty"`
	SourceJob         *GenerationSourceJobSummary `json:"source_job,omitempty"`
}

// GenerationTemplateSummary is a compact template summary embedded into run responses.
type GenerationTemplateSummary struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug"`
	Kind         string `json:"kind"`
	Engine       string `json:"engine"`
	VersionID    string `json:"version_id"`
	VersionNo    int    `json:"version_no"`
	VersionTitle string `json:"version_title,omitempty"`
}

// GenerationSourceJobSummary is a compact source analysis job summary.
type GenerationSourceJobSummary struct {
	ID          string  `json:"id"`
	Status      string  `json:"status"`
	Language    string  `json:"language"`
	CommitHash  string  `json:"commit_hash,omitempty"`
	CompletedAt *string `json:"completed_at,omitempty"`
}

// GenerationRunListResponse represents a list response for generation runs.
type GenerationRunListResponse struct {
	Runs  []GenerationRunResponse `json:"runs"`
	Total int64                   `json:"total"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ToGenerationRunResponse converts a generation run model into an API response.
func ToGenerationRunResponse(run *models.GenerationRun) GenerationRunResponse {
	var sourceJobID *string
	if run.SourceJobID != nil {
		value := run.SourceJobID.String()
		sourceJobID = &value
	}

	response := GenerationRunResponse{
		ID:                run.ID.String(),
		ProjectID:         run.ProjectID.String(),
		RequestedBy:       run.RequestedBy.String(),
		Mode:              run.Mode,
		TargetKind:        run.TargetKind,
		Status:            run.Status,
		TemplateID:        run.TemplateID.String(),
		TemplateVersionID: run.TemplateVersionID.String(),
		SourceJobID:       sourceJobID,
		SourceFingerprint: run.SourceFingerprint,
		ModelProvider:     run.ModelProvider,
		ModelName:         run.ModelName,
		OutputLanguage:    run.OutputLanguage,
		RequestConfig:     parseJSONPayload(run.RequestConfig, "{}"),
		ContextPlan:       parseJSONPayload(run.ContextPlan, "{}"),
		ErrorMessage:      run.ErrorMessage,
		CreatedAt:         run.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:         run.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}

	if run.StartedAt != nil {
		value := run.StartedAt.Format("2006-01-02T15:04:05Z")
		response.StartedAt = &value
	}
	if run.CompletedAt != nil {
		value := run.CompletedAt.Format("2006-01-02T15:04:05Z")
		response.CompletedAt = &value
	}
	if run.Template.ID != [16]byte{} && run.TemplateVersion.ID != [16]byte{} {
		response.Template = &GenerationTemplateSummary{
			ID:           run.Template.ID.String(),
			Name:         run.Template.Name,
			Slug:         run.Template.Slug,
			Kind:         run.Template.Kind,
			Engine:       run.Template.Engine,
			VersionID:    run.TemplateVersion.ID.String(),
			VersionNo:    run.TemplateVersion.VersionNo,
			VersionTitle: run.TemplateVersion.Title,
		}
	}
	if run.SourceJob != nil {
		var completedAt *string
		if run.SourceJob.CompletedAt != nil {
			value := run.SourceJob.CompletedAt.Format("2006-01-02T15:04:05Z")
			completedAt = &value
		}
		response.SourceJob = &GenerationSourceJobSummary{
			ID:          run.SourceJob.ID.String(),
			Status:      string(run.SourceJob.Status),
			Language:    run.SourceJob.Language,
			CommitHash:  run.SourceJob.CommitHash,
			CompletedAt: completedAt,
		}
	}

	return response
}

func parseJSONPayload(raw, fallback string) json.RawMessage {
	if raw == "" {
		return json.RawMessage(fallback)
	}

	var payload json.RawMessage
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return json.RawMessage(fallback)
	}

	return payload
}
