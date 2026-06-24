package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestInsightFakeReturnsSeededStats(t *testing.T) {
	fake := &InsightFake{Stats: map[string]query.GraphStats{"p1": {TotalNodes: 2}}}

	got, err := fake.GraphStatistics(context.Background(), "p1")
	if err != nil {
		t.Fatalf("GraphStatistics returned error: %v", err)
	}
	if got.TotalNodes != 2 {
		t.Fatalf("TotalNodes = %d, want 2", got.TotalNodes)
	}
}

func TestInsightFakeReturnsProjectInsightsAndRecordsLimit(t *testing.T) {
	insights := &neo4jclient.GraphInsights{Summary: neo4jclient.GraphInsightsSummary{Packages: 3}}
	fake := &InsightFake{
		ProjectInsightSnapshots: map[string]*neo4jclient.GraphInsights{"p1": insights},
		ProjectLimits:           map[string]int{},
	}

	got, err := fake.ProjectInsights(context.Background(), "p1", 5)
	if err != nil {
		t.Fatalf("ProjectInsights returned error: %v", err)
	}
	if got != insights {
		t.Fatalf("ProjectInsights returned %#v, want seeded insights", got)
	}
	if fake.ProjectLimits["p1"] != 5 {
		t.Fatalf("limit = %d, want 5", fake.ProjectLimits["p1"])
	}
}

func TestInsightFakeReturnsDrilldownAndRecordsLimit(t *testing.T) {
	selector := neo4jclient.InsightSelector{Kind: "function", ID: "fn1"}
	key := InsightDrilldownKey("p1", selector)
	drilldown := &neo4jclient.InsightDrilldown{Kind: "function", Title: "Run"}
	fake := &InsightFake{
		Drilldowns:      map[string]*neo4jclient.InsightDrilldown{key: drilldown},
		DrilldownLimits: map[string]int{},
	}

	got, err := fake.InsightDrilldown(context.Background(), "p1", selector, 12)
	if err != nil {
		t.Fatalf("InsightDrilldown returned error: %v", err)
	}
	if got != drilldown {
		t.Fatalf("InsightDrilldown returned %#v, want seeded drilldown", got)
	}
	if fake.DrilldownLimits[key] != 12 {
		t.Fatalf("limit = %d, want 12", fake.DrilldownLimits[key])
	}
}
