package query

import (
	"context"
)

// GraphData is a stable-ID graph facts read model shared by graph query seams.
type GraphData struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// GraphNode is a stable-ID graph node. Properties carries storage-derived facts
// such as layout_version, file, package, and source ranges without exposing the
// storage DTO type.
type GraphNode struct {
	ID         string         `json:"id"`
	Type       string         `json:"type"`
	Name       string         `json:"name"`
	Properties map[string]any `json:"properties,omitempty"`
}

// GraphEdge is a stable-ID graph relation between two GraphNode IDs.
type GraphEdge struct {
	Source     string         `json:"source"`
	Target     string         `json:"target"`
	Type       string         `json:"type"`
	Properties map[string]any `json:"properties,omitempty"`
}

// KnowledgeReader is the Cards UA KnowledgeGraph facts seam.
type KnowledgeReader interface {
	ReadKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*GraphData, error)
}
