// Package doclink provides bidirectional document linking handlers and services.
package doclink

import (
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// --- Requests ---

// SyncLinksRequest is the body for POST /templates/:id/versions/:versionId/links/sync.
type SyncLinksRequest struct {
	Links []ParsedLinkDTO `json:"links" binding:"required"`
}

// ParsedLinkDTO represents a single link parsed from editor content.
type ParsedLinkDTO struct {
	TargetTemplateID string `json:"target_template_id" binding:"required,uuid"`
	AnchorText       string `json:"anchor_text"`
	ContextSnippet   string `json:"context_snippet"`
	BlockIndex       int    `json:"block_index"`
}

// --- Responses ---

// LinkResponse represents a document link in API responses.
type LinkResponse struct {
	ID               string           `json:"id"`
	SourceTemplateID string           `json:"source_template_id"`
	TargetTemplateID string           `json:"target_template_id"`
	AnchorText       string           `json:"anchor_text"`
	ContextSnippet   string           `json:"context_snippet"`
	BlockIndex       int              `json:"block_index"`
	Template         *TemplateSummary `json:"template,omitempty"`
	CreatedAt        string           `json:"created_at"`
}

// TemplateSummary is a compact template view for link responses.
type TemplateSummary struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Slug    string `json:"slug"`
	Summary string `json:"summary,omitempty"`
}

// OutgoingLinksResponse lists outgoing links from a document.
type OutgoingLinksResponse struct {
	Links []LinkResponse `json:"links"`
	Total int            `json:"total"`
}

// BacklinksResponse lists incoming links (backlinks) to a document.
type BacklinksResponse struct {
	Links []LinkResponse `json:"links"`
	Total int            `json:"total"`
}

// SyncLinksResponse reports results of a link sync operation.
type SyncLinksResponse struct {
	Added   int `json:"added"`
	Removed int `json:"removed"`
	Total   int `json:"total"`
}

// GraphNode represents a node in the document relationship graph.
type GraphNode struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
	// LinkCount is the total number of outgoing + incoming links.
	LinkCount int `json:"link_count"`
}

// GraphEdge represents a directed edge in the document relationship graph.
type GraphEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
}

// LinkGraphResponse contains the document relationship graph data.
type LinkGraphResponse struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error string `json:"error"`
}

// --- Converters ---

func toLinkResponse(link *models.DocumentLink, tpl *models.Template) LinkResponse {
	resp := LinkResponse{
		ID:               link.ID.String(),
		SourceTemplateID: link.SourceTemplateID.String(),
		TargetTemplateID: link.TargetTemplateID.String(),
		AnchorText:       link.AnchorText,
		ContextSnippet:   link.ContextSnippet,
		BlockIndex:       link.BlockIndex,
		CreatedAt:        link.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}
	if tpl != nil {
		resp.Template = &TemplateSummary{
			ID:      tpl.ID.String(),
			Name:    tpl.Name,
			Slug:    tpl.Slug,
			Summary: tpl.Summary,
		}
	}
	return resp
}
