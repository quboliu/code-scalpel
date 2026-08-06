package query

import "context"

// FileGraphNode represents a node in a file-scoped graph.
type FileGraphNode struct {
	ID            string `json:"id"`
	StableID      string `json:"stable_id,omitempty"`
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name"`
	Type          string `json:"type"`
	File          string `json:"file"`
	StartLine     int    `json:"start_line"`
	EndLine       int    `json:"end_line"`
	Internal      bool   `json:"internal"`
}

// FileGraphEdge represents an edge in a file-scoped graph.
type FileGraphEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Type   string `json:"type"`
}

// FileGraphResult holds the complete file-scoped graph.
type FileGraphResult struct {
	Nodes         []FileGraphNode `json:"nodes"`
	Edges         []FileGraphEdge `json:"edges"`
	FilePath      string          `json:"file_path"`
	InternalCount int             `json:"internal_count"`
	ExternalCount int             `json:"external_count"`
	Truncated     bool            `json:"truncated"`
}

// FileGraphReader is the file-scoped graph seam.
type FileGraphReader interface {
	FileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*FileGraphResult, error)
}
