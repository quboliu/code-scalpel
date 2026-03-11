// Package artifact provides generation artifact handlers and DTOs.
package artifact

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ArtifactRunSummary stores compact run metadata needed by artifact views.
type ArtifactRunSummary struct {
	ID                string     `json:"id"`
	Status            string     `json:"status"`
	Mode              string     `json:"mode"`
	TargetKind        string     `json:"target_kind"`
	TemplateID        string     `json:"template_id"`
	TemplateName      string     `json:"template_name"`
	TemplateSlug      string     `json:"template_slug"`
	TemplateVersionID string     `json:"template_version_id"`
	TemplateVersionNo int        `json:"template_version_no"`
	TemplateTitle     string     `json:"template_title,omitempty"`
	CompletedAt       *time.Time `json:"completed_at,omitempty"`
}

// ArtifactResponse represents a generation artifact.
type ArtifactResponse struct {
	ID               string              `json:"id"`
	GenerationRunID  string              `json:"generation_run_id"`
	ProjectID        string              `json:"project_id"`
	ArtifactType     string              `json:"artifact_type"`
	Engine           string              `json:"engine"`
	Title            string              `json:"title"`
	Summary          string              `json:"summary,omitempty"`
	Status           string              `json:"status"`
	ObjectKey        string              `json:"object_key,omitempty"`
	PreviewText      string              `json:"preview_text,omitempty"`
	RenderedMeta     any                 `json:"rendered_meta"`
	VersionNo        int                 `json:"version_no"`
	ParentArtifactID *string             `json:"parent_artifact_id,omitempty"`
	CreatedBy        string              `json:"created_by"`
	CreatedAt        time.Time           `json:"created_at"`
	UpdatedAt        time.Time           `json:"updated_at"`
	Run              *ArtifactRunSummary `json:"run,omitempty"`
}

// ArtifactListResponse represents a paginated artifact list.
type ArtifactListResponse struct {
	Artifacts []ArtifactResponse `json:"artifacts"`
	Total     int64              `json:"total"`
	Page      int                `json:"page"`
	PageSize  int                `json:"page_size"`
}

// ArtifactContentResponse returns artifact body content.
type ArtifactContentResponse struct {
	ArtifactID    string `json:"artifact_id"`
	Storage       string `json:"storage"`
	InlineContent string `json:"inline_content,omitempty"`
	ObjectKey     string `json:"object_key,omitempty"`
}

// ErrorResponse represents an artifact error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ToArtifactResponse converts a model artifact to API shape.
func ToArtifactResponse(artifact *models.GenerationArtifact) ArtifactResponse {
	var renderedMeta any = map[string]any{}
	if artifact.RenderedMeta != "" {
		var parsed any
		if err := json.Unmarshal([]byte(artifact.RenderedMeta), &parsed); err == nil {
			renderedMeta = parsed
		}
	}

	var parentArtifactID *string
	if artifact.ParentArtifactID != nil {
		value := artifact.ParentArtifactID.String()
		parentArtifactID = &value
	}

	response := ArtifactResponse{
		ID:               artifact.ID.String(),
		GenerationRunID:  artifact.GenerationRunID.String(),
		ProjectID:        artifact.ProjectID.String(),
		ArtifactType:     artifact.ArtifactType,
		Engine:           artifact.Engine,
		Title:            artifact.Title,
		Summary:          artifact.Summary,
		Status:           artifact.Status,
		ObjectKey:        artifact.ObjectKey,
		PreviewText:      artifact.PreviewText,
		RenderedMeta:     renderedMeta,
		VersionNo:        artifact.VersionNo,
		ParentArtifactID: parentArtifactID,
		CreatedBy:        artifact.CreatedBy.String(),
		CreatedAt:        artifact.CreatedAt,
		UpdatedAt:        artifact.UpdatedAt,
	}

	if artifact.GenerationRun.ID != uuid.Nil {
		response.Run = &ArtifactRunSummary{
			ID:                artifact.GenerationRun.ID.String(),
			Status:            artifact.GenerationRun.Status,
			Mode:              artifact.GenerationRun.Mode,
			TargetKind:        artifact.GenerationRun.TargetKind,
			TemplateID:        artifact.GenerationRun.TemplateID.String(),
			TemplateName:      artifact.GenerationRun.Template.Name,
			TemplateSlug:      artifact.GenerationRun.Template.Slug,
			TemplateVersionID: artifact.GenerationRun.TemplateVersionID.String(),
			TemplateVersionNo: artifact.GenerationRun.TemplateVersion.VersionNo,
			TemplateTitle:     artifact.GenerationRun.TemplateVersion.Title,
			CompletedAt:       artifact.GenerationRun.CompletedAt,
		}
	}

	return response
}
