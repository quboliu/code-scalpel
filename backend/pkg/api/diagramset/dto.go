// Package diagramset exposes Diagram Sets CRUD + search over HTTP.
//
// Persistence model lives in internal/models/diagram_set.go.
// Indexing (LLM auto-tag + embedding) is handled out-of-band by the indexer
// in pkg/diagramsets (P1-γ); this package only owns synchronous request paths.
package diagramset

import (
	"encoding/json"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ErrorResponse is the standard error envelope used by all handlers in this package.
type ErrorResponse struct {
	Error string `json:"error"`
}

// DiagramTagInput is the user-facing tag shape on create / update. Namespace
// is implicitly "user" for all inputs — "auto" tags are produced server-side
// by the indexer.
type DiagramTagInput struct {
	Tag    string  `json:"tag" binding:"required,min=1,max=64"`
	Weight float32 `json:"weight"`
}

// CreateDiagramSetRequest creates a new user-authored Diagram Set.
type CreateDiagramSetRequest struct {
	Name        string            `json:"name" binding:"required,min=1,max=255"`
	Engine      string            `json:"engine" binding:"required,oneof=mermaid plantuml graphviz d2 markmap excalidraw drawio"`
	Source      string            `json:"source" binding:"required"`
	IR          json.RawMessage   `json:"ir,omitempty"`
	Description string            `json:"description" binding:"max=2000"`
	Thumbnail   string            `json:"thumbnail" binding:"max=512"`
	Tags        []DiagramTagInput `json:"tags"`
}

// UpdateDiagramSetRequest patches mutable fields. nil = leave unchanged.
// Tags, if non-nil, fully replaces the user-namespace tag set (auto tags untouched).
type UpdateDiagramSetRequest struct {
	Name        *string            `json:"name" binding:"omitempty,min=1,max=255"`
	Engine      *string            `json:"engine" binding:"omitempty,oneof=mermaid plantuml graphviz d2 markmap excalidraw drawio"`
	Source      *string            `json:"source"`
	IR          *json.RawMessage   `json:"ir,omitempty"`
	Description *string            `json:"description"`
	Thumbnail   *string            `json:"thumbnail"`
	Tags        *[]DiagramTagInput `json:"tags"`
}

// PublishDiagramSetRequest publishes the caller's current latest version.
type PublishDiagramSetRequest struct {
	ExpectedVersionNo *int `json:"expected_version_no" binding:"required"`
}

// SearchDiagramSetRequest drives two-path retrieval. In P1-β, only Engine /
// Tags / Intent (LIKE) filters apply; StyleRefID is parsed but ignored until
// P1-γ wires in pgvector cosine.
type SearchDiagramSetRequest struct {
	Intent     string   `json:"intent"`
	Engine     string   `json:"engine" binding:"omitempty,oneof=mermaid plantuml graphviz d2 markmap excalidraw drawio"`
	Tags       []string `json:"tags"`
	StyleRefID string   `json:"style_ref_id" binding:"omitempty,uuid"`
	TopK       int      `json:"top_k"`
}

// DiagramSetResponse is the public shape of one diagram in API responses.
type DiagramSetResponse struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Engine      string          `json:"engine"`
	Source      string          `json:"source"`
	IR          json.RawMessage `json:"ir,omitempty"`
	Description string          `json:"description,omitempty"`
	// Thumbnail is a browser-facing relative URL to the pre-rendered preview
	// (e.g. "/diagrams/<id>/thumbnail?v=<ts>"), populated only when the
	// thumbnail has been rendered (ThumbnailStatus == ready). Empty otherwise,
	// so the frontend falls back to client-side rendering. (task 202605210841)
	Thumbnail             string  `json:"thumbnail,omitempty"`
	ThumbnailStatus       string  `json:"thumbnail_status,omitempty"`
	Author                string  `json:"author,omitempty"`
	SourceKind            string  `json:"source_kind"`
	Visibility            string  `json:"visibility"`
	LatestVersionNo       int     `json:"latest_version_no"`
	PublishedVersionID    *string `json:"published_version_id"`
	HasUnpublishedChanges bool    `json:"has_unpublished_changes"`
	// CanEdit reports whether the requesting user may mutate this diagram
	// (owner & non-builtin). Set by the Get handler; the read-only public
	// /diagram-sets/[id] page hides save/edit affordances when false.
	CanEdit bool `json:"can_edit"`
	// ForkedFromID 记 fork 血缘（Market fork 产生的副本指向源图）。
	ForkedFromID *string              `json:"forked_from_id,omitempty"`
	Tags         []DiagramTagResponse `json:"tags"`
	CreatedAt    string               `json:"created_at"`
	UpdatedAt    string               `json:"updated_at"`
}

// DiagramTagResponse mirrors models.DiagramTag, separating namespace so the
// frontend can render user vs auto chips differently.
type DiagramTagResponse struct {
	Namespace string  `json:"namespace"`
	Tag       string  `json:"tag"`
	Weight    float32 `json:"weight"`
	Locked    bool    `json:"locked"`
}

// ListDiagramSetsResponse paginates a list call.
type ListDiagramSetsResponse struct {
	Items    []DiagramSetResponse `json:"items"`
	Total    int64                `json:"total"`
	Page     int                  `json:"page"`
	PageSize int                  `json:"page_size"`
}

// SearchMatch is one ranked hit from the search endpoint.
//
// In P1-β, Scores has a single "sql" key reflecting the heuristic SQL ranking.
// P1-γ extends this to {"content": ..., "style": ..., "tag": ...} with vector
// cosine values and a weighted Final.
type SearchMatch struct {
	Diagram DiagramSetResponse `json:"diagram"`
	Scores  map[string]float32 `json:"scores"`
	Final   float32            `json:"final"`
}

// SearchDiagramSetsResponse wraps the ranked hits.
type SearchDiagramSetsResponse struct {
	Matches []SearchMatch `json:"matches"`
}

// ReindexResponse is the placeholder return from POST /diagrams/:id/reindex.
// P1-γ will populate JobID with a real job id once the indexer is wired up.
type ReindexResponse struct {
	JobID  string `json:"job_id"`
	Status string `json:"status"`
}

// ToDiagramResponse converts a model row into the public response shape.
func ToDiagramResponse(d *models.DiagramSet) DiagramSetResponse {
	tags := make([]DiagramTagResponse, 0, len(d.Tags))
	for _, t := range d.Tags {
		tags = append(tags, DiagramTagResponse{
			Namespace: string(t.Namespace),
			Tag:       t.Tag,
			Weight:    t.Weight,
			Locked:    t.Locked,
		})
	}
	// The stored Thumbnail column is a MinIO object key, not a browser URL.
	// Expose a stable proxy URL only once the render succeeded; `?v=` is the
	// content version (updated_at) so an edited diagram busts the HTTP cache.
	thumbnailURL := ""
	if d.ThumbnailStatus == models.ThumbnailReady && d.Thumbnail != "" {
		thumbnailURL = fmt.Sprintf("/diagrams/%s/thumbnail?v=%d", d.ID.String(), d.UpdatedAt.Unix())
	}
	// has_unpublished_changes 由 service 的 applyPublishedSnapshotsForViewer 按内容比对算好
	// （owner-only；公共/非 owner 恒 false）。不再用 latest_version_no 判定（Update 不 bump 版本号会失灵）。
	hasUnpublishedChanges := d.HasUnpublishedChanges
	var publishedVersionID *string
	if d.PublishedVersionID != nil {
		s := d.PublishedVersionID.String()
		publishedVersionID = &s
	}
	status := d.ThumbnailStatus
	// Older rows recorded native browser engines as failed before local previews existed.
	if models.ClientRenderedThumbnail(d.Engine) && status != models.ThumbnailReady {
		status = models.ThumbnailClient
	}
	resp := DiagramSetResponse{
		ID:                    d.ID.String(),
		Name:                  d.Name,
		Engine:                d.Engine,
		Source:                d.Source,
		Description:           d.Description,
		Thumbnail:             thumbnailURL,
		ThumbnailStatus:       string(status),
		Author:                d.Author,
		SourceKind:            string(d.SourceKind),
		Visibility:            string(d.Visibility),
		LatestVersionNo:       d.LatestVersionNo,
		PublishedVersionID:    publishedVersionID,
		HasUnpublishedChanges: hasUnpublishedChanges,
		Tags:                  tags,
		CreatedAt:             d.CreatedAt.UTC().Format("2006-01-02T15:04:05Z"),
		UpdatedAt:             d.UpdatedAt.UTC().Format("2006-01-02T15:04:05Z"),
	}
	if d.ForkedFromID != nil {
		s := d.ForkedFromID.String()
		resp.ForkedFromID = &s
	}
	if d.IR != nil && *d.IR != "" {
		resp.IR = json.RawMessage(*d.IR)
	}
	return resp
}
