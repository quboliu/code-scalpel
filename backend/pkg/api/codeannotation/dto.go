package codeannotation

import (
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type CreateRequest struct {
	FilePath         string `json:"file_path" binding:"required"`
	StartLine        int    `json:"start_line" binding:"required,min=1"`
	EndLine          int    `json:"end_line" binding:"required,min=1"`
	SelectedTextHash string `json:"selected_text_hash"`
	BodyMarkdown     string `json:"body_markdown" binding:"required"`
}

type UpdateRequest struct {
	FilePath         *string `json:"file_path"`
	StartLine        *int    `json:"start_line"`
	EndLine          *int    `json:"end_line"`
	SelectedTextHash *string `json:"selected_text_hash"`
	BodyMarkdown     *string `json:"body_markdown"`
	Status           *string `json:"status"`
}

type AnnotationResponse struct {
	ID               string    `json:"id"`
	ProjectID        string    `json:"project_id"`
	FilePath         string    `json:"file_path"`
	StartLine        int       `json:"start_line"`
	EndLine          int       `json:"end_line"`
	SelectedTextHash string    `json:"selected_text_hash,omitempty"`
	BodyMarkdown     string    `json:"body_markdown"`
	Status           string    `json:"status"`
	CreatedBy        string    `json:"created_by"`
	UpdatedBy        string    `json:"updated_by"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type ListResponse struct {
	Items []AnnotationResponse `json:"items"`
	Total int                  `json:"total"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

func ToResponse(a models.CodeAnnotation) AnnotationResponse {
	return AnnotationResponse{
		ID:               a.ID.String(),
		ProjectID:        a.ProjectID.String(),
		FilePath:         a.FilePath,
		StartLine:        a.StartLine,
		EndLine:          a.EndLine,
		SelectedTextHash: a.SelectedTextHash,
		BodyMarkdown:     a.BodyMarkdown,
		Status:           a.Status,
		CreatedBy:        a.CreatedBy.String(),
		UpdatedBy:        a.UpdatedBy.String(),
		CreatedAt:        a.CreatedAt,
		UpdatedAt:        a.UpdatedAt,
	}
}
