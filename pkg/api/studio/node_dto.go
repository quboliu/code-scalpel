package studio

import (
	"encoding/json"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateFolderRequest is the body for POST /studio/folders.
type CreateFolderRequest struct {
	// ParentID is the containing folder; omit or null to create at the root.
	ParentID *string `json:"parent_id" binding:"omitempty,uuid"`
	Name     string  `json:"name" binding:"required,min=1,max=512"`
}

// CreateDraftRequest is the body for POST /studio/drafts. It creates the
// underlying Document/DiagramSet draft and the tree node together.
type CreateDraftRequest struct {
	// ParentID is the containing folder; omit or null to create at the root.
	ParentID *string `json:"parent_id" binding:"omitempty,uuid"`
	Kind     string  `json:"kind" binding:"required,oneof=document diagram"`
	// Name defaults to "未命名" when empty.
	Name string `json:"name" binding:"omitempty,max=512"`
	// Engine is required when kind=diagram, ignored otherwise.
	Engine string `json:"engine" binding:"omitempty,oneof=mermaid d2 markmap graphviz plantuml excalidraw drawio"`
}

// UpdateNodeRequest is the body for PATCH /studio/nodes/:id. Both fields are
// optional. ParentID uses json.RawMessage so the service can tell "field
// absent" (leave parent unchanged) from "field present and null" (move to
// root) from "field present with a uuid" (reparent).
type UpdateNodeRequest struct {
	Name     *string         `json:"name" binding:"omitempty,min=1,max=512"`
	ParentID json.RawMessage `json:"parent_id"`
}

// parentProvided reports whether the PATCH body carried a parent_id key.
func (r UpdateNodeRequest) parentProvided() bool {
	return len(r.ParentID) > 0
}

// NodeResponse is one Studio tree node as serialized to the client (snake_case).
type NodeResponse struct {
	ID        string  `json:"id"`
	OwnerID   string  `json:"owner_id"`
	ParentID  *string `json:"parent_id"`
	Kind      string  `json:"kind"`
	Name      string  `json:"name"`
	RefID     *string `json:"ref_id"`
	Engine    *string `json:"engine"`
	SortOrder int     `json:"sort_order"`
	CreatedAt string  `json:"created_at"`
	UpdatedAt string  `json:"updated_at"`
}

// ListNodesResponse is the flat list returned by GET /studio/nodes.
type ListNodesResponse struct {
	Nodes []NodeResponse `json:"nodes"`
}

func toNodeResponse(n *models.StudioNode) NodeResponse {
	resp := NodeResponse{
		ID:        n.ID.String(),
		OwnerID:   n.OwnerID.String(),
		Kind:      n.Kind,
		Name:      n.Name,
		SortOrder: n.SortOrder,
		CreatedAt: n.CreatedAt.UTC().Format(time.RFC3339),
		UpdatedAt: n.UpdatedAt.UTC().Format(time.RFC3339),
	}
	if n.ParentID != nil {
		s := n.ParentID.String()
		resp.ParentID = &s
	}
	if n.RefID != nil {
		s := n.RefID.String()
		resp.RefID = &s
	}
	if n.Engine != "" {
		e := n.Engine
		resp.Engine = &e
	}
	return resp
}
