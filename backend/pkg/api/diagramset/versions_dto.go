package diagramset

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateDiagramSetVersionRequest creates a new immutable revision of a
// DiagramSet's body + render params. Mirrors CreateTemplateVersionRequest from
// the legacy templates package so the fusion (task 202605182307) can preserve
// every field-level capability (system_prompt / theme_config.params / etc).
type CreateDiagramSetVersionRequest struct {
	Title             string          `json:"title" binding:"max=255"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json"`
	IR                json.RawMessage `json:"ir,omitempty"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
}

// DiagramSetVersionResponse is the public shape of one version row.
type DiagramSetVersionResponse struct {
	ID                string          `json:"id"`
	DiagramSetID      string          `json:"diagram_set_id"`
	VersionNo         int             `json:"version_no"`
	Title             string          `json:"title,omitempty"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json,omitempty"`
	IR                json.RawMessage `json:"ir,omitempty"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
	CreatedBy         *string         `json:"created_by,omitempty"`
	CreatedAt         string          `json:"created_at"`
}

// ListDiagramSetVersionsResponse wraps a versions listing (descending version_no).
type ListDiagramSetVersionsResponse struct {
	Versions []DiagramSetVersionResponse `json:"versions"`
	Total    int                         `json:"total"`
}

func versionToResponse(v models.DiagramSetVersion) DiagramSetVersionResponse {
	return ToVersionResponse(v)
}

func ToVersionResponse(v models.DiagramSetVersion) DiagramSetVersionResponse {
	resp := DiagramSetVersionResponse{
		ID:                v.ID.String(),
		DiagramSetID:      v.DiagramSetID.String(),
		VersionNo:         v.VersionNo,
		Title:             v.Title,
		SystemPrompt:      v.SystemPrompt,
		InstructionPrompt: v.InstructionPrompt,
		ContentSchema:     json.RawMessage(emptyIfBlank(v.ContentSchema, "{}")),
		TemplateBody:      v.TemplateBody,
		ThemeConfig:       json.RawMessage(emptyIfBlank(v.ThemeConfig, "{}")),
		ValidationRules:   json.RawMessage(emptyIfBlank(v.ValidationRules, "{}")),
		IsDefault:         v.IsDefault,
		CreatedAt:         v.CreatedAt.UTC().Format("2006-01-02T15:04:05Z"),
	}
	if v.ContentJSON != nil {
		resp.ContentJSON = json.RawMessage(*v.ContentJSON)
	}
	if v.IR != nil && *v.IR != "" {
		resp.IR = json.RawMessage(*v.IR)
	}
	if v.CreatedBy != nil {
		id := v.CreatedBy.String()
		resp.CreatedBy = &id
	}
	return resp
}

func emptyIfBlank(s, fallback string) string {
	if s == "" {
		return fallback
	}
	return s
}
