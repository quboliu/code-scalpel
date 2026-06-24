package memstore

import (
	"context"
	"fmt"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// InsightFake is an in-memory query.InsightReader. Tests seed per-project stats and
// assert how a caller (e.g. the graph_statistics tool) derives metrics — no Neo4j.
type InsightFake struct {
	Stats                   map[string]query.GraphStats
	StatsErrors             map[string]error
	ProjectInsightSnapshots map[string]*neo4jclient.GraphInsights
	ProjectErrors           map[string]error
	ProjectLimits           map[string]int
	Drilldowns              map[string]*neo4jclient.InsightDrilldown
	DrilldownErrors         map[string]error
	DrilldownLimits         map[string]int
}

var _ query.InsightReader = (*InsightFake)(nil)

func (f *InsightFake) GraphStatistics(_ context.Context, projectID string) (query.GraphStats, error) {
	if f == nil {
		return query.GraphStats{}, nil
	}
	if err := f.StatsErrors[projectID]; err != nil {
		return query.GraphStats{}, err
	}
	return f.Stats[projectID], nil
}

func (f *InsightFake) ProjectInsights(_ context.Context, projectID string, limit int) (*neo4jclient.GraphInsights, error) {
	if f == nil {
		return nil, nil
	}
	if f.ProjectLimits != nil {
		f.ProjectLimits[projectID] = limit
	}
	if err := f.ProjectErrors[projectID]; err != nil {
		return nil, err
	}
	return f.ProjectInsightSnapshots[projectID], nil
}

func (f *InsightFake) InsightDrilldown(_ context.Context, projectID string, selector neo4jclient.InsightSelector, limit int) (*neo4jclient.InsightDrilldown, error) {
	if f == nil {
		return nil, nil
	}
	key := InsightDrilldownKey(projectID, selector)
	if f.DrilldownLimits != nil {
		f.DrilldownLimits[key] = limit
	}
	if err := f.DrilldownErrors[key]; err != nil {
		return nil, err
	}
	return f.Drilldowns[key], nil
}

func InsightDrilldownKey(projectID string, selector neo4jclient.InsightSelector) string {
	return fmt.Sprintf("%s:%s:%s:%s:%s", projectID, selector.Kind, selector.ID, selector.Key, selector.Target)
}
