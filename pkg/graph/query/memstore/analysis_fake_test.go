package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeAnalyzeImpactUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	var gotEntityID string
	var gotMaxDepth int
	fake := &AnalysisFake{
		AnalyzeImpactFunc: func(_ context.Context, projectID, entityID string, maxDepth int) (*neo4jclient.ImpactReport, error) {
			gotProjectID = projectID
			gotEntityID = entityID
			gotMaxDepth = maxDepth
			return &neo4jclient.ImpactReport{
				DirectCallers:     []neo4jclient.EntitySummary{{ID: entityID, Name: "target"}},
				TransitiveCallers: []neo4jclient.CallerInfo{{ID: entityID, Depth: maxDepth}},
				AffectedPackages:  []string{projectID},
			}, nil
		},
	}

	got, err := fake.AnalyzeImpact(context.Background(), "p1", "entity:target", 3)
	if err != nil {
		t.Fatalf("AnalyzeImpact returned error: %v", err)
	}
	if gotProjectID != "p1" || gotEntityID != "entity:target" || gotMaxDepth != 3 {
		t.Fatalf("args project=%q entity=%q depth=%d, want p1/entity:target/3", gotProjectID, gotEntityID, gotMaxDepth)
	}
	if got == nil || len(got.DirectCallers) != 1 || got.DirectCallers[0].ID != "entity:target" ||
		len(got.TransitiveCallers) != 1 || got.TransitiveCallers[0].Depth != 3 {
		t.Fatalf("impact = %#v, want scripted impact", got)
	}
}
