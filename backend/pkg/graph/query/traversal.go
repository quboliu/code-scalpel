package query

import "context"

// PathNode is one node on a path through the knowledge graph.
type PathNode struct {
	ID            string
	Name          string
	Type          string
	QualifiedName string
	// ElementID bridges path results back into the explorer's elementId
	// namespace（画布合并/子图导出用）；property-id 消费方（agent 工具）可忽略。
	ElementID string
}

// GraphPath is a single path between two entities: its ordered nodes, the edge
// kinds traversed, and its length.
type GraphPath struct {
	Nodes     []PathNode
	EdgeTypes []string
	Depth     int
}

// TraversalReader is the subgraph-traversal seam (slice S-2). It is read-only and
// project-scoped (projectID is a required argument; scoping lives inside the
// adapter, never spliced into query text by callers).
//
// FindAllPaths returns up to `limit` paths (shortest first) from `from` to `to`,
// where each endpoint matches by entity id OR qualified name, bounded to depth
// `maxDepth`. The adapter clamps maxDepth/limit to safe ceilings.
type TraversalReader interface {
	FindAllPaths(ctx context.Context, projectID, from, to string, maxDepth, limit int) ([]GraphPath, error)
}
