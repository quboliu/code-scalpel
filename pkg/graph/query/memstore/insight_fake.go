package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// InsightFake is an in-memory query.InsightReader. Tests seed per-project stats and
// assert how a caller (e.g. the graph_statistics tool) derives metrics — no Neo4j.
type InsightFake struct {
	Stats map[string]query.GraphStats
}

var _ query.InsightReader = (*InsightFake)(nil)

func (f *InsightFake) GraphStatistics(_ context.Context, projectID string) (query.GraphStats, error) {
	return f.Stats[projectID], nil
}
