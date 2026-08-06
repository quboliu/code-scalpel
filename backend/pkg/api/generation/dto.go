// Package generation provides generation run handlers and services.
package generation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// CreateGenerationRunRequest represents a request to create a generation run.
//
// task 202605191058: template_id / template_version_id → diagram_set_id /
// diagram_set_version_id; reference_document_ids is the D3 doc-as-context list
// (up to 5 documents attached as supplementary prompt context).
type CreateGenerationRunRequest struct {
	Mode                 string                        `json:"mode" binding:"required,oneof=document diagram"`
	TargetKind           string                        `json:"target_kind" binding:"required,min=1,max=64"`
	DiagramSetID         string                        `json:"diagram_set_id" binding:"required,uuid"`
	DiagramSetVersionID  string                        `json:"diagram_set_version_id" binding:"required,uuid"`
	ReferenceDocumentIDs []string                      `json:"reference_document_ids" binding:"omitempty,max=5,dive,uuid"`
	SourceJobID          *string                       `json:"source_job_id" binding:"omitempty,uuid"`
	OutputLanguage       string                        `json:"output_language" binding:"omitempty,oneof=zh en"`
	ModelProvider        string                        `json:"model_provider" binding:"omitempty,max=64"`
	ModelName            string                        `json:"model_name" binding:"omitempty,max=128"`
	RequestConfig        json.RawMessage               `json:"request_config"`
	ParadigmReferences   []paradigmreference.Reference `json:"paradigm_references,omitempty"`
}

// GenerationRunResponse represents a generation run in API responses.
type GenerationRunResponse struct {
	ID                   string                       `json:"id"`
	ProjectID            string                       `json:"project_id"`
	RequestedBy          string                       `json:"requested_by"`
	Mode                 string                       `json:"mode"`
	TargetKind           string                       `json:"target_kind"`
	Status               string                       `json:"status"`
	DiagramSetID         string                       `json:"diagram_set_id"`
	DiagramSetVersionID  string                       `json:"diagram_set_version_id"`
	ReferenceDocumentIDs []string                     `json:"reference_document_ids,omitempty"`
	SourceJobID          *string                      `json:"source_job_id,omitempty"`
	SourceFingerprint    string                       `json:"source_fingerprint"`
	ModelProvider        string                       `json:"model_provider,omitempty"`
	ModelName            string                       `json:"model_name,omitempty"`
	OutputLanguage       string                       `json:"output_language"`
	RequestConfig        json.RawMessage              `json:"request_config"`
	ContextPlan          json.RawMessage              `json:"context_plan"`
	ErrorMessage         string                       `json:"error_message,omitempty"`
	StartedAt            *string                      `json:"started_at,omitempty"`
	CompletedAt          *string                      `json:"completed_at,omitempty"`
	CreatedAt            string                       `json:"created_at"`
	UpdatedAt            string                       `json:"updated_at"`
	DiagramSet           *GenerationDiagramSetSummary `json:"diagram_set,omitempty"`
	SourceJob            *GenerationSourceJobSummary  `json:"source_job,omitempty"`
}

// GenerationDiagramSetSummary is a compact diagram set summary embedded in run responses.
// Replaces the legacy GenerationTemplateSummary.
type GenerationDiagramSetSummary struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug,omitempty"`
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

	// reference_document_ids is stored as a jsonb string array
	var refDocIDs []string
	if run.ReferenceDocumentIDs != "" && run.ReferenceDocumentIDs != "[]" {
		_ = json.Unmarshal([]byte(run.ReferenceDocumentIDs), &refDocIDs)
	}

	response := GenerationRunResponse{
		ID:                   run.ID.String(),
		ProjectID:            run.ProjectID.String(),
		RequestedBy:          run.RequestedBy.String(),
		Mode:                 run.Mode,
		TargetKind:           run.TargetKind,
		Status:               run.Status,
		DiagramSetID:         run.DiagramSetID.String(),
		DiagramSetVersionID:  run.DiagramSetVersionID.String(),
		ReferenceDocumentIDs: refDocIDs,
		SourceJobID:          sourceJobID,
		SourceFingerprint:    run.SourceFingerprint,
		ModelProvider:        run.ModelProvider,
		ModelName:            run.ModelName,
		OutputLanguage:       run.OutputLanguage,
		RequestConfig:        parseJSONPayload(run.RequestConfig, "{}"),
		ContextPlan:          parseJSONPayload(run.ContextPlan, "{}"),
		ErrorMessage:         run.ErrorMessage,
		CreatedAt:            run.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:            run.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}

	if run.StartedAt != nil {
		value := run.StartedAt.Format("2006-01-02T15:04:05Z")
		response.StartedAt = &value
	}
	if run.CompletedAt != nil {
		value := run.CompletedAt.Format("2006-01-02T15:04:05Z")
		response.CompletedAt = &value
	}
	if run.DiagramSet.ID != [16]byte{} && run.DiagramSetVersion.ID != [16]byte{} {
		slug := ""
		if run.DiagramSet.Slug != nil {
			slug = *run.DiagramSet.Slug
		}
		response.DiagramSet = &GenerationDiagramSetSummary{
			ID:           run.DiagramSet.ID.String(),
			Name:         run.DiagramSet.Name,
			Slug:         slug,
			Engine:       run.DiagramSet.Engine,
			VersionID:    run.DiagramSetVersion.ID.String(),
			VersionNo:    run.DiagramSetVersion.VersionNo,
			VersionTitle: run.DiagramSetVersion.Title,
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
