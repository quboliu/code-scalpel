package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeGetCallersUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	var gotFunctionID string
	var gotMaxDepth int
	fake := &AnalysisFake{
		GetCallersFunc: func(_ context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
			gotProjectID = projectID
			gotFunctionID = functionID
			gotMaxDepth = maxDepth
			return []neo4jclient.CallerInfo{{ID: "fn:caller", Name: functionID, Depth: maxDepth}}, nil
		},
	}

	got, err := fake.GetCallers(context.Background(), "p1", "fn:target", 3)
	if err != nil {
		t.Fatalf("GetCallers returned error: %v", err)
	}
	if gotProjectID != "p1" || gotFunctionID != "fn:target" || gotMaxDepth != 3 {
		t.Fatalf("args project=%q function=%q depth=%d, want p1/fn:target/3", gotProjectID, gotFunctionID, gotMaxDepth)
	}
	if len(got) != 1 || got[0].ID != "fn:caller" || got[0].Name != "fn:target" || got[0].Depth != 3 {
		t.Fatalf("callers = %#v, want scripted caller", got)
	}
}
