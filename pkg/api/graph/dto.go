// Package graph provides graph query handlers.
package graph

import (
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// GraphResponse represents graph data in API responses.
type GraphResponse struct {
	Nodes      []neo4j.Node `json:"nodes"`
	Edges      []neo4j.Edge `json:"edges"`
	TotalNodes int          `json:"total_nodes"`
	TotalEdges int          `json:"total_edges"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
