// Package doccollection provides handlers and services for user-owned
// document collections and their documents.
package doccollection

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// CreateCollectionRequest represents a request to create a document collection.
type CreateCollectionRequest struct {
	Name        string `json:"name" binding:"required,min=1,max=255"`
	Slug        string `json:"slug" binding:"omitempty,max=255"`
	Icon        string `json:"icon" binding:"omitempty,max=32"`
	Description string `json:"description" binding:"omitempty,max=4000"`
}

// UpdateCollectionRequest represents a request to update a collection.
type UpdateCollectionRequest struct {
	Name        *string `json:"name" binding:"omitempty,min=1,max=255"`
	Icon        *string `json:"icon" binding:"omitempty,max=32"`
	Description *string `json:"description" binding:"omitempty,max=4000"`
}

// CollectionResponse represents a collection in API responses.
type CollectionResponse struct {
	ID          string `json:"id"`
	OwnerID     string `json:"owner_id"`
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Icon        string `json:"icon,omitempty"`
	Description string `json:"description,omitempty"`
	SortOrder   int    `json:"sort_order"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
}

// ListCollectionsResponse represents a collection list response.
type ListCollectionsResponse struct {
	Collections []CollectionResponse `json:"collections"`
	Total       int64                `json:"total"`
}

// CreateDocumentRequest represents a request to create a document.
type CreateDocumentRequest struct {
	Title     string          `json:"title" binding:"required,min=1,max=512"`
	Icon      string          `json:"icon" binding:"omitempty,max=32"`
	Tags      []string        `json:"tags"`
	Content   json.RawMessage `json:"content"`
	Markdown  string          `json:"markdown"`
	Framework *string         `json:"framework"`
	ParentID  *string         `json:"parent_id" binding:"omitempty,uuid"`
}

// UpdateDocumentRequest represents a partial update of a document.
type UpdateDocumentRequest struct {
	Title       *string          `json:"title" binding:"omitempty,min=1,max=512"`
	Icon        *string          `json:"icon" binding:"omitempty,max=32"`
	Tags        *[]string        `json:"tags"`
	Content     *json.RawMessage `json:"content"`
	Markdown    *string          `json:"markdown"`
	Framework   *string          `json:"framework"`
	Attachments json.RawMessage  `json:"attachments"`
	IsArchived  *bool            `json:"is_archived"`
}

// TagCount represents a tag with its document count.
//
// Task 202605240500：扩展 namespace / color，由 ListTags LEFT JOIN tag_metadata
// 填充；无 metadata 行时 namespace='user' / color=”，前端 fallback hash 配色。
type TagCount struct {
	Name      string `json:"name"`
	Count     int64  `json:"count"`
	Namespace string `json:"namespace,omitempty"` // 'user' | 'auto'
	Color     string `json:"color,omitempty"`     // 空表示 fallback hash 配色
}

// ListTagsResponse represents an aggregated tag list response.
type ListTagsResponse struct {
	Tags  []TagCount `json:"tags"`
	Total int        `json:"total"`
}

// UpdateTagRequest 用于 PATCH /document-collections/:id/tags/:name。
type UpdateTagRequest struct {
	NewName     *string `json:"new_name" binding:"omitempty,min=1,max=50"`
	Color       *string `json:"color" binding:"omitempty,max=32"`
	Description *string `json:"description" binding:"omitempty,max=4000"`
	Namespace   *string `json:"namespace" binding:"omitempty,oneof=user auto"`
}

// MergeTagsRequest 用于 POST /document-collections/:id/tags/merge。
type MergeTagsRequest struct {
	From string `json:"from" binding:"required,min=1,max=50"`
	To   string `json:"to" binding:"required,min=1,max=50"`
}

// PinDocumentRequest 用于 POST /documents/:id/pin。
type PinDocumentRequest struct {
	IsPinned bool `json:"is_pinned"`
}

// PublishDocumentRequest publishes the current live document body. The
// expected revision is optional because legacy documents may not have a
// revision yet.
type PublishDocumentRequest struct {
	ExpectedRevisionID *string `json:"expected_revision_id" binding:"omitempty,uuid"`
}

// RunExtractionRequest is the body for POST /documents/:id/extract.
// type ∈ {"structure", "format", "reasoning"} — one of the predefined
// agent workflows that analyze the document body and write the result
// into documents.attachments[type].
type RunExtractionRequest struct {
	Type string `json:"type" binding:"required"`
}

// DocumentTemplateBindingRequest represents PUT /documents/:id/template.
// nil / omitted / empty template_version_id clears the binding.
type DocumentTemplateBindingRequest struct {
	TemplateVersionID *string `json:"template_version_id"`
}

type BoundTemplateSummary struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}

type DocumentTemplateBindingResponse struct {
	Bound                  bool                  `json:"bound"`
	BoundTemplateVersionID *string               `json:"bound_template_version_id,omitempty"`
	Template               *BoundTemplateSummary `json:"template,omitempty"`
	VersionNo              *int                  `json:"version_no,omitempty"`
	Paradigm               json.RawMessage       `json:"paradigm,omitempty"`
	SchemaVersion          *int                  `json:"schema_version,omitempty"`
	IsOutdated             bool                  `json:"is_outdated"`
	LatestVersionID        *string               `json:"latest_version_id,omitempty"`
	LatestVersionNo        *int                  `json:"latest_version_no,omitempty"`
}

// ExtractionWorkflowInfo describes one of the predefined doc-analysis
// agents for the agent workbench inventory.
type ExtractionWorkflowInfo struct {
	Slug         string   `json:"slug"`         // structure | format | reasoning
	Name         string   `json:"name"`         // human label, zh
	Description  string   `json:"description"`  // one-line summary
	Icon         string   `json:"icon"`         // emoji
	OutputShape  []string `json:"output_shape"` // bullet list of expected sections
	SystemPrompt string   `json:"system_prompt"`
	BoundTo      string   `json:"bound_to"` // "document"
	LLMProvider  string   `json:"llm_provider"`
	LLMModel     string   `json:"llm_model"`
}

type ListExtractionWorkflowsResponse struct {
	Workflows []ExtractionWorkflowInfo `json:"workflows"`
	Total     int                      `json:"total"`
}

// DocumentResponse represents a document in API responses.
type DocumentResponse struct {
	ID           string          `json:"id"`
	CollectionID string          `json:"collection_id"`
	OwnerID      string          `json:"owner_id"`
	Visibility   string          `json:"visibility"`
	ParentID     *string         `json:"parent_id,omitempty"`
	Title        string          `json:"title"`
	Icon         string          `json:"icon,omitempty"`
	Tags         json.RawMessage `json:"tags"`
	Content      json.RawMessage `json:"content"`
	Markdown     string          `json:"markdown,omitempty"`
	Framework    string          `json:"framework,omitempty"`
	Attachments  json.RawMessage `json:"attachments"`
	SortOrder    int             `json:"sort_order"`
	WordCount    int             `json:"word_count"`
	IsArchived   bool            `json:"is_archived"`
	// Task 202605240500：置顶 doc 排在前
	IsPinned              bool    `json:"is_pinned"`
	PublishedRevisionID   *string `json:"published_revision_id"`
	HasUnpublishedChanges bool    `json:"has_unpublished_changes"`
	CreatedBy             string  `json:"created_by"`
	CreatedAt             string  `json:"created_at"`
	UpdatedAt             string  `json:"updated_at"`
	// SourceSpaceItemID 溯源：若本 Document 由某 codeset space 文件懒接入而来，
	// 此字段记录来源 SpaceItem 的 ID，供前端列表对已接入文件去重。
	SourceSpaceItemID *string `json:"source_space_item_id,omitempty"`
}

// ListDocumentsResponse represents a document list response.
type ListDocumentsResponse struct {
	Documents []DocumentResponse `json:"documents"`
	Total     int64              `json:"total"`
}

// ListPublicDocumentsResponse represents the public Articles library page.
type ListPublicDocumentsResponse struct {
	Documents []DocumentResponse `json:"documents"`
	Total     int64              `json:"total"`
	Page      int                `json:"page"`
	PageSize  int                `json:"page_size"`
}

// DocumentPreviewResponse is the compact reading preview used by
// /doc-collections. It intentionally excludes document actions, tags and other
// management metadata.
type DocumentPreviewResponse struct {
	Summary       string                 `json:"summary"`
	SummarySource string                 `json:"summary_source"`
	Images        []DocumentPreviewImage `json:"images"`
	// Cached 表示本次响应来自 attachments.preview_cache 懒解析缓存（task 202607110513）。
	Cached bool `json:"cached"`
}

// DocumentPreviewImage describes one image in markdown order.
type DocumentPreviewImage struct {
	Index             int    `json:"index"`
	URL               string `json:"url"`
	Alt               string `json:"alt,omitempty"`
	Title             string `json:"title,omitempty"`
	Caption           string `json:"caption,omitempty"`
	Description       string `json:"description,omitempty"`
	DescriptionSource string `json:"description_source"`
}

// ToCollectionResponse converts a collection model to an API response.
func ToCollectionResponse(c *models.DocumentCollection) CollectionResponse {
	return CollectionResponse{
		ID:          c.ID.String(),
		OwnerID:     c.OwnerID.String(),
		Name:        c.Name,
		Slug:        c.Slug,
		Icon:        c.Icon,
		Description: c.Description,
		SortOrder:   c.SortOrder,
		CreatedAt:   c.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:   c.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

// ToDocumentResponse converts a document model to an API response.
func ToDocumentResponse(d *models.Document) DocumentResponse {
	var parentID *string
	if d.ParentID != nil {
		id := d.ParentID.String()
		parentID = &id
	}
	var publishedRevisionID *string
	if d.PublishedRevisionID != nil {
		id := d.PublishedRevisionID.String()
		publishedRevisionID = &id
	}

	content := json.RawMessage(d.Content)
	if len(content) == 0 {
		content = json.RawMessage("{}")
	}

	tags := json.RawMessage(d.Tags)
	if len(tags) == 0 {
		tags = json.RawMessage("[]")
	}

	attachments := json.RawMessage(d.Attachments)
	if len(attachments) == 0 {
		attachments = json.RawMessage("{}")
	}

	hasUnpublishedChanges := d.HasUnpublishedChanges
	if d.PublishedRevisionID == nil {
		hasUnpublishedChanges = true
	}

	var sourceSpaceItemID *string
	if d.SourceSpaceItemID != nil {
		id := d.SourceSpaceItemID.String()
		sourceSpaceItemID = &id
	}

	return DocumentResponse{
		ID:                    d.ID.String(),
		CollectionID:          d.CollectionID.String(),
		OwnerID:               d.OwnerID.String(),
		Visibility:            d.Visibility,
		ParentID:              parentID,
		Title:                 d.Title,
		Icon:                  d.Icon,
		Tags:                  tags,
		Content:               content,
		Markdown:              d.Markdown,
		Framework:             d.Framework,
		Attachments:           attachments,
		SortOrder:             d.SortOrder,
		WordCount:             d.WordCount,
		IsArchived:            d.IsArchived,
		IsPinned:              d.IsPinned,
		PublishedRevisionID:   publishedRevisionID,
		HasUnpublishedChanges: hasUnpublishedChanges,
		CreatedBy:             d.CreatedBy.String(),
		CreatedAt:             d.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:             d.UpdatedAt.Format("2006-01-02T15:04:05Z"),
		SourceSpaceItemID:     sourceSpaceItemID,
	}
}
