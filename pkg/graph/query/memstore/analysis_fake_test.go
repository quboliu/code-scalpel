package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeGetComplexityReportUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	var gotMinComplexity int
	var gotLimit int
	fake := &AnalysisFake{
		GetComplexityReportFunc: func(_ context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error) {
			gotProjectID = projectID
			gotMinComplexity = minComplexity
			gotLimit = limit
			return []neo4jclient.HotspotEntry{{ID: projectID, Name: "target", Count: minComplexity + limit}}, nil
		},
	}

	got, err := fake.GetComplexityReport(context.Background(), "p1", 5, 10)
	if err != nil {
		t.Fatalf("GetComplexityReport returned error: %v", err)
	}
	if gotProjectID != "p1" || gotMinComplexity != 5 || gotLimit != 10 {
		t.Fatalf("args project=%q min=%d limit=%d, want p1/5/10", gotProjectID, gotMinComplexity, gotLimit)
	}
	if len(got) != 1 || got[0].ID != "p1" || got[0].Count != 15 {
		t.Fatalf("complexity report = %#v, want scripted hotspot", got)
	}
}
