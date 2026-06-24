package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// TypeCount is a count of nodes or edges of one kind.
type TypeCount struct {
	Type  string
	Count int
}

// GraphStats are project-wide knowledge-graph counts: totals plus per-kind
// breakdowns for nodes and edges. Derived metrics (density, average degree) are
// presentation concerns computed by callers, not stored here.
type GraphStats struct {
	TotalNodes  int
	TotalEdges  int
	NodesByType []TypeCount
	EdgesByType []TypeCount
}

// InsightReader is the aggregate-insight seam (slice S-2). Read-only,
// project-scoped (projectID required; scoping inside the adapter).
type InsightReader interface {
	GraphStatistics(ctx context.Context, projectID string) (GraphStats, error)
	ProjectInsights(ctx context.Context, projectID string, limit int) (*neo4jclient.GraphInsights, error)
	InsightDrilldown(ctx context.Context, projectID string, selector neo4jclient.InsightSelector, limit int) (*neo4jclient.InsightDrilldown, error)
}
