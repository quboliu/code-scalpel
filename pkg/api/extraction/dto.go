// Package extraction provides template extraction handlers and services.
package extraction

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// --- Requests ---

// CreateExtractionRequest is the body for POST /templates/:id/versions/:versionId/extract.
type CreateExtractionRequest struct {
	ExtractionType string `json:"extraction_type" binding:"required,oneof=structure format reasoning"`
	ModelProvider  string `json:"model_provider"`
	ModelName      string `json:"model_name"`
}

// UpdateExtractionRequest is the body for PUT /extractions/:id.
type UpdateExtractionRequest struct {
	EditedContent json.RawMessage `json:"edited_content" binding:"required"`
}

// --- Responses ---

// ExtractionResponse represents an extraction in API responses.
type ExtractionResponse struct {
	ID               string           `json:"id"`
	SourceTemplateID string           `json:"source_template_id"`
	SourceVersionID  string           `json:"source_version_id"`
	ExtractionType   string           `json:"extraction_type"`
	Status           string           `json:"status"`
	ExtractedContent json.RawMessage  `json:"extracted_content,omitempty"`
	EditedContent    json.RawMessage  `json:"edited_content,omitempty"`
	ExtractedMeta    json.RawMessage  `json:"extracted_meta"`
	SavedAsVersionID *string          `json:"saved_as_version_id,omitempty"`
	ModelProvider    string           `json:"model_provider"`
	ModelName        string           `json:"model_name"`
	CreatedBy        string           `json:"created_by"`
	CreatedAt        string           `json:"created_at"`
	UpdatedAt        string           `json:"updated_at"`
}

// ExtractionListResponse is the response for listing extractions.
type ExtractionListResponse struct {
	Extractions []ExtractionResponse `json:"extractions"`
	Total       int64                `json:"total"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error string `json:"error"`
}

// --- Converters ---

func toExtractionResponse(e *models.TemplateExtraction) ExtractionResponse {
	resp := ExtractionResponse{
		ID:               e.ID.String(),
		SourceTemplateID: e.SourceTemplateID.String(),
		SourceVersionID:  e.SourceVersionID.String(),
		ExtractionType:   e.ExtractionType,
		Status:           e.Status,
		ExtractedMeta:    parseJSON(e.ExtractedMeta, "{}"),
		ModelProvider:    e.ModelProvider,
		ModelName:        e.ModelName,
		CreatedBy:        e.CreatedBy.String(),
		CreatedAt:        e.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:        e.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
	if e.ExtractedContent != nil {
		resp.ExtractedContent = parseJSON(*e.ExtractedContent, "null")
	}
	if e.EditedContent != nil {
		resp.EditedContent = parseJSON(*e.EditedContent, "null")
	}
	if e.SavedAsVersionID != nil {
		id := e.SavedAsVersionID.String()
		resp.SavedAsVersionID = &id
	}
	return resp
}

func parseJSON(raw, fallback string) json.RawMessage {
	if raw == "" {
		return json.RawMessage(fallback)
	}
	var v json.RawMessage
	if err := json.Unmarshal([]byte(raw), &v); err != nil {
		return json.RawMessage(fallback)
	}
	return v
}
