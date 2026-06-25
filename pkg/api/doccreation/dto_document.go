package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type CreateDocumentRequest struct {
	Title    string          `json:"title"`
	Markdown string          `json:"markdown"`
	Content  json.RawMessage `json:"content"`
	Tags     []string        `json:"tags"`
}

type UpdateDocumentRequest struct {
	Title    *string          `json:"title"`
	Markdown *string          `json:"markdown"`
	Content  *json.RawMessage `json:"content"`
	Summary  *string          `json:"summary"`
}

type RecoverDraftRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
}

type ForkDraftFromRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
	Title      string `json:"title"`
}

type DocumentResponse struct {
	Document        DocumentItemResponse      `json:"document"`
	CurrentRevision *DocumentRevisionResponse `json:"current_revision,omitempty"`
}

type DocumentItemResponse struct {
	ID                    string          `json:"id"`
	CollectionID          string          `json:"collection_id"`
	OwnerID               string          `json:"owner_id"`
	Visibility            string          `json:"visibility"`
	ParentID              *string         `json:"parent_id,omitempty"`
	Title                 string          `json:"title"`
	Icon                  string          `json:"icon,omitempty"`
	Tags                  json.RawMessage `json:"tags"`
	Content               json.RawMessage `json:"content"`
	Markdown              string          `json:"markdown,omitempty"`
	Framework             string          `json:"framework,omitempty"`
	Attachments           json.RawMessage `json:"attachments"`
	SortOrder             int             `json:"sort_order"`
	WordCount             int             `json:"word_count"`
	IsArchived            bool            `json:"is_archived"`
	IsPinned              bool            `json:"is_pinned"`
	PublishedRevisionID   *string         `json:"published_revision_id"`
	HasUnpublishedChanges bool            `json:"has_unpublished_changes"`
	CreatedBy             string          `json:"created_by"`
	CreatedAt             string          `json:"created_at"`
	UpdatedAt             string          `json:"updated_at"`
	SourceSpaceItemID     *string         `json:"source_space_item_id,omitempty"`
}

type SourceDocumentResponse struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Tags      []string `json:"tags"`
	WordCount int      `json:"word_count"`
	Summary   string   `json:"summary"`
	UpdatedAt string   `json:"updated_at"`
}

type ListSourceDocumentsResponse struct {
	Documents []SourceDocumentResponse `json:"documents"`
	Total     int64                    `json:"total"`
}

type DocumentRevisionResponse struct {
	ID                        string          `json:"id"`
	DocumentID                string          `json:"document_id"`
	ParentRevisionID          *string         `json:"parent_revision_id,omitempty"`
	MarkdownSnapshot          string          `json:"markdown_snapshot"`
	ContentSnapshot           json.RawMessage `json:"content_snapshot"`
	PatchJSON                 json.RawMessage `json:"patch_json"`
	SessionID                 *string         `json:"session_id,omitempty"`
	ProposalID                *string         `json:"proposal_id,omitempty"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DiagramUsages             json.RawMessage `json:"diagram_usages"`
	ChangeKind                string          `json:"change_kind"`
	ApplyMode                 string          `json:"apply_mode"`
	Summary                   string          `json:"summary,omitempty"`
	CreatedBy                 string          `json:"created_by"`
	CreatedAt                 string          `json:"created_at"`
}

type ListRevisionsResponse struct {
	Revisions []DocumentRevisionResponse `json:"revisions"`
	Total     int64                      `json:"total"`
}

func toDocumentResponse(doc *models.Document, revision *models.DocumentRevision) DocumentResponse {
	res := DocumentResponse{
		Document: toDocumentItemResponse(doc),
	}
	if revision != nil {
		rev := toRevisionResponse(revision)
		res.CurrentRevision = &rev
	}
	return res
}

func toDocumentItemResponse(doc *models.Document) DocumentItemResponse {
	hasUnpublishedChanges := doc.HasUnpublishedChanges
	if doc.PublishedRevisionID == nil {
		hasUnpublishedChanges = true
	}

	return DocumentItemResponse{
		ID:                    doc.ID.String(),
		CollectionID:          doc.CollectionID.String(),
		OwnerID:               doc.OwnerID.String(),
		Visibility:            doc.Visibility,
		ParentID:              uuidString(doc.ParentID),
		Title:                 doc.Title,
		Icon:                  doc.Icon,
		Tags:                  rawOrDefault(doc.Tags, "[]"),
		Content:               rawOrDefault(doc.Content, "{}"),
		Markdown:              doc.Markdown,
		Framework:             doc.Framework,
		Attachments:           rawOrDefault(doc.Attachments, "{}"),
		SortOrder:             doc.SortOrder,
		WordCount:             doc.WordCount,
		IsArchived:            doc.IsArchived,
		IsPinned:              doc.IsPinned,
		PublishedRevisionID:   uuidString(doc.PublishedRevisionID),
		HasUnpublishedChanges: hasUnpublishedChanges,
		CreatedBy:             doc.CreatedBy.String(),
		CreatedAt:             formatTime(doc.CreatedAt),
		UpdatedAt:             formatTime(doc.UpdatedAt),
		SourceSpaceItemID:     uuidString(doc.SourceSpaceItemID),
	}
}

func toRevisionResponse(r *models.DocumentRevision) DocumentRevisionResponse {
	if r == nil {
		return DocumentRevisionResponse{}
	}
	return DocumentRevisionResponse{
		ID:                        r.ID.String(),
		DocumentID:                r.DocumentID.String(),
		ParentRevisionID:          uuidString(r.ParentRevisionID),
		MarkdownSnapshot:          r.MarkdownSnapshot,
		ContentSnapshot:           rawOrDefault(r.ContentSnapshot, "{}"),
		PatchJSON:                 rawOrDefault(r.PatchJSON, "{}"),
		SessionID:                 uuidString(r.SessionID),
		ProposalID:                uuidString(r.ProposalID),
		DocumentTemplateVersionID: uuidString(r.DocumentTemplateVersionID),
		SourceProjectIDs:          rawOrDefault(r.SourceProjectIDs, "[]"),
		DiagramUsages:             rawOrDefault(r.DiagramUsages, "[]"),
		ChangeKind:                r.ChangeKind,
		ApplyMode:                 r.ApplyMode,
		Summary:                   r.Summary,
		CreatedBy:                 r.CreatedBy.String(),
		CreatedAt:                 formatTime(r.CreatedAt),
	}
}
