package documenttemplate

import "encoding/json"

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

type CreateTemplateRequest struct {
	Slug            string          `json:"slug"`
	Name            string          `json:"name" binding:"required"`
	Description     string          `json:"description"`
	Category        string          `json:"category"`
	Tags            []string        `json:"tags"`
	BodyMarkdown    string          `json:"body_markdown"`
	Paradigm        json.RawMessage `json:"paradigm"`
	SchemaVersion   *int            `json:"schema_version"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
}

type UpdateTemplateRequest struct {
	Name        *string  `json:"name"`
	Description *string  `json:"description"`
	Category    *string  `json:"category"`
	Tags        []string `json:"tags"`
}

type CreateVersionRequest struct {
	BodyMarkdown    string          `json:"body_markdown"`
	Paradigm        json.RawMessage `json:"paradigm"`
	SchemaVersion   *int            `json:"schema_version"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
	SetDefault      bool            `json:"set_default"`
}

type SetDefaultVersionRequest struct {
	VersionID string `json:"version_id" binding:"required,uuid"`
}

type TemplateResponse struct {
	ID               string            `json:"id"`
	Slug             string            `json:"slug"`
	Name             string            `json:"name"`
	Description      string            `json:"description,omitempty"`
	Category         string            `json:"category,omitempty"`
	Tags             json.RawMessage   `json:"tags"`
	Visibility       string            `json:"visibility"`
	OwnerID          *string           `json:"owner_id,omitempty"`
	DefaultVersionID *string           `json:"default_version_id,omitempty"`
	Status           string            `json:"status"`
	Versions         []VersionResponse `json:"versions,omitempty"`
	CreatedAt        string            `json:"created_at"`
	UpdatedAt        string            `json:"updated_at"`
}

type VersionResponse struct {
	ID              string          `json:"id"`
	TemplateID      string          `json:"template_id"`
	VersionNo       int             `json:"version_no"`
	BodyMarkdown    string          `json:"body_markdown"`
	Paradigm        json.RawMessage `json:"paradigm"`
	SchemaVersion   int             `json:"schema_version"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	// Deprecated: diagram_slots is kept only for backward compatibility.
	DiagramSlots  json.RawMessage `json:"diagram_slots"`
	SampleContext json.RawMessage `json:"sample_context"`
	Status        string          `json:"status"`
	CreatedBy     *string         `json:"created_by,omitempty"`
	CreatedAt     string          `json:"created_at"`
	UpdatedAt     string          `json:"updated_at"`
}

type ListResponse struct {
	Templates []TemplateResponse `json:"templates"`
	Total     int64              `json:"total"`
}

type BoundDocumentResponse struct {
	ID                     string `json:"id"`
	Title                  string `json:"title"`
	BoundTemplateVersionID string `json:"bound_template_version_id"`
	VersionNo              int    `json:"version_no"`
	IsOutdated             bool   `json:"is_outdated"`
}

type BoundDocumentsResponse struct {
	Documents []BoundDocumentResponse `json:"documents"`
	Total     int64                   `json:"total"`
}
