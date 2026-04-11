// Package template provides template management handlers and services.
package template

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ListCategoriesResponse represents a category list response.
type ListCategoriesResponse struct {
	Categories []TemplateCategoryResponse `json:"categories"`
	Total      int64                      `json:"total"`
}

// TemplateCategoryResponse represents a template category in API responses.
type TemplateCategoryResponse struct {
	ID        string  `json:"id"`
	Kind      string  `json:"kind"`
	Name      string  `json:"name"`
	Slug      string  `json:"slug"`
	ParentID  *string `json:"parent_id,omitempty"`
	SortOrder int     `json:"sort_order"`
	CreatedAt string  `json:"created_at"`
	UpdatedAt string  `json:"updated_at"`
}

// CreateTemplateRequest represents a request to create a template.
type CreateTemplateRequest struct {
	Kind       string   `json:"kind" binding:"required,oneof=document diagram"`
	Engine     string   `json:"engine" binding:"required,oneof=markdown mermaid graphviz d2 plantuml"`
	CategoryID *string  `json:"category_id" binding:"omitempty,uuid"`
	Name       string   `json:"name" binding:"required,min=1,max=255"`
	Slug       string   `json:"slug" binding:"required,min=1,max=255"`
	Summary    string   `json:"summary" binding:"max=2000"`
	Tags       []string `json:"tags"`
	Status     string   `json:"status" binding:"omitempty,oneof=draft active archived"`
	Visibility string   `json:"visibility" binding:"required,oneof=private public"`
}

// UpdateTemplateRequest represents a request to update mutable template fields.
type UpdateTemplateRequest struct {
	CategoryID *string   `json:"category_id"`
	Name       *string   `json:"name" binding:"omitempty,min=1,max=255"`
	Summary    *string   `json:"summary" binding:"omitempty,max=2000"`
	Tags       *[]string `json:"tags"`
	Status     *string   `json:"status" binding:"omitempty,oneof=draft active archived"`
	Visibility *string   `json:"visibility" binding:"omitempty,oneof=private public"`
}

// TemplateResponse represents a template in API responses.
type TemplateResponse struct {
	ID              string                   `json:"id"`
	Kind            string                   `json:"kind"`
	Engine          string                   `json:"engine"`
	Category        *TemplateCategorySummary `json:"category,omitempty"`
	OwnerID         *string                  `json:"owner_id,omitempty"`
	Name            string                   `json:"name"`
	Slug            string                   `json:"slug"`
	Summary         string                   `json:"summary,omitempty"`
	Tags            []string                 `json:"tags"`
	Status          string                   `json:"status"`
	Visibility      string                   `json:"visibility"`
	LatestVersionNo int                      `json:"latest_version_no"`
	DefaultVersion  *TemplateVersionSummary  `json:"default_version,omitempty"`
	LatestVersion   *TemplateVersionSummary  `json:"latest_version,omitempty"`
	CreatedAt       string                   `json:"created_at"`
	UpdatedAt       string                   `json:"updated_at"`
}

// TemplateCategorySummary represents a compact category summary.
type TemplateCategorySummary struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}

// TemplateVersionSummary represents a compact template version summary.
type TemplateVersionSummary struct {
	ID           string `json:"id"`
	VersionNo    int    `json:"version_no"`
	Title        string `json:"title,omitempty"`
	IsDefault    bool   `json:"is_default"`
	TemplateBody string `json:"template_body,omitempty"`
	CreatedAt    string `json:"created_at"`
}

// TemplateListResponse represents a paginated template list response.
type TemplateListResponse struct {
	Templates    []TemplateResponse `json:"templates"`
	Total        int64              `json:"total"`
	Page         int                `json:"page"`
	PageSize     int                `json:"page_size"`
	// EngineCounts provides server-side template counts grouped by engine for the
	// current visibility filter. Included on the first page so the UI can render
	// all engine filter tabs without waiting for all pages to load.
	EngineCounts map[string]int64 `json:"engine_counts,omitempty"`
}

// CreateTemplateVersionRequest represents a request to create a template version.
type CreateTemplateVersionRequest struct {
	Title             string          `json:"title" binding:"max=255"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
}

// TemplateVersionResponse represents a template version in API responses.
type TemplateVersionResponse struct {
	ID                string          `json:"id"`
	TemplateID        string          `json:"template_id"`
	VersionNo         int             `json:"version_no"`
	Title             string          `json:"title,omitempty"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json,omitempty"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
	CreatedBy         *string         `json:"created_by,omitempty"`
	CreatedAt         string          `json:"created_at"`
}

// TemplateVersionListResponse represents a list of template versions.
type TemplateVersionListResponse struct {
	Versions []TemplateVersionResponse `json:"versions"`
	Total    int64                     `json:"total"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ToCategoryResponse converts a category model to an API response.
func ToCategoryResponse(category *models.TemplateCategory) TemplateCategoryResponse {
	var parentID *string
	if category.ParentID != nil {
		id := category.ParentID.String()
		parentID = &id
	}

	return TemplateCategoryResponse{
		ID:        category.ID.String(),
		Kind:      category.Kind,
		Name:      category.Name,
		Slug:      category.Slug,
		ParentID:  parentID,
		SortOrder: category.SortOrder,
		CreatedAt: category.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt: category.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

// ToTemplateResponse converts a template model and optional version summaries to an API response.
func ToTemplateResponse(template *models.Template, defaultVersion, latestVersion *models.TemplateVersion) TemplateResponse {
	var ownerID *string
	if template.OwnerID != nil {
		id := template.OwnerID.String()
		ownerID = &id
	}

	var category *TemplateCategorySummary
	if template.Category != nil {
		category = &TemplateCategorySummary{
			ID:   template.Category.ID.String(),
			Kind: template.Category.Kind,
			Name: template.Category.Name,
			Slug: template.Category.Slug,
		}
	}

	return TemplateResponse{
		ID:              template.ID.String(),
		Kind:            template.Kind,
		Engine:          template.Engine,
		Category:        category,
		OwnerID:         ownerID,
		Name:            template.Name,
		Slug:            template.Slug,
		Summary:         template.Summary,
		Tags:            parseStringArray(template.Tags),
		Status:          template.Status,
		Visibility:      template.Visibility,
		LatestVersionNo: template.LatestVersionNo,
		DefaultVersion:  toTemplateVersionSummary(defaultVersion),
		LatestVersion:   toTemplateVersionSummary(latestVersion),
		CreatedAt:       template.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:       template.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

// ToTemplateVersionResponse converts a template version model to an API response.
func ToTemplateVersionResponse(version *models.TemplateVersion) TemplateVersionResponse {
	var createdBy *string
	if version.CreatedBy != nil {
		id := version.CreatedBy.String()
		createdBy = &id
	}

	var contentJSON json.RawMessage
	if version.ContentJSON != nil {
		contentJSON = parseJSONPayload(*version.ContentJSON, "null")
	}

	return TemplateVersionResponse{
		ID:                version.ID.String(),
		TemplateID:        version.TemplateID.String(),
		VersionNo:         version.VersionNo,
		Title:             version.Title,
		SystemPrompt:      version.SystemPrompt,
		InstructionPrompt: version.InstructionPrompt,
		ContentSchema:     parseJSONPayload(version.ContentSchema, "{}"),
		TemplateBody:      version.TemplateBody,
		ContentJSON:       contentJSON,
		ThemeConfig:       parseJSONPayload(version.ThemeConfig, "{}"),
		ValidationRules:   parseJSONPayload(version.ValidationRules, "{}"),
		IsDefault:         version.IsDefault,
		CreatedBy:         createdBy,
		CreatedAt:         version.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

func toTemplateVersionSummary(version *models.TemplateVersion) *TemplateVersionSummary {
	if version == nil {
		return nil
	}

	return &TemplateVersionSummary{
		ID:           version.ID.String(),
		VersionNo:    version.VersionNo,
		Title:        version.Title,
		IsDefault:    version.IsDefault,
		TemplateBody: version.TemplateBody,
		CreatedAt:    version.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

func parseStringArray(raw string) []string {
	if raw == "" {
		return []string{}
	}

	var tags []string
	if err := json.Unmarshal([]byte(raw), &tags); err != nil {
		return []string{}
	}
	return tags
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
