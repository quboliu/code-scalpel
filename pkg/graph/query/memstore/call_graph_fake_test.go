package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestCallGraphFakeCallersUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &CallGraphFake{
		CallersFunc: func(_ context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
			return []query.CallerInfo{{ID: projectID, Name: functionID, Depth: maxDepth}}, nil
		},
	}

	got, err := fake.Callers(context.Background(), "p1", "fn1", 3)
	if err != nil {
		t.Fatalf("Callers returned error: %v", err)
	}
	if len(fake.CallersCalls) != 1 || fake.CallersCalls[0] != (CallersCall{ProjectID: "p1", FunctionID: "fn1", MaxDepth: 3}) {
		t.Fatalf("calls = %#v, want p1/fn1/3", fake.CallersCalls)
	}
	if len(got) != 1 || got[0].Name != "fn1" || got[0].Depth != 3 {
		t.Fatalf("callers = %#v, want scripted caller", got)
	}
}

func TestCallGraphFakeRecordsCalls(t *testing.T) {
	fake := &CallGraphFake{}

	if _, err := fake.Callees(context.Background(), "p1", "fn1", 2); err != nil {
		t.Fatalf("Callees returned error: %v", err)
	}
	if _, err := fake.CallPath(context.Background(), "p1", "from", "to", 5); err != nil {
		t.Fatalf("CallPath returned error: %v", err)
	}
	if _, err := fake.CallHotspots(context.Background(), "p1", 10); err != nil {
		t.Fatalf("CallHotspots returned error: %v", err)
	}

	if len(fake.CalleesCalls) != 1 || fake.CalleesCalls[0] != (CalleesCall{ProjectID: "p1", FunctionID: "fn1", MaxDepth: 2}) {
		t.Fatalf("callees calls = %#v", fake.CalleesCalls)
	}
	if len(fake.CallPathCalls) != 1 || fake.CallPathCalls[0] != (CallPathCall{ProjectID: "p1", FromID: "from", ToID: "to", MaxDepth: 5}) {
		t.Fatalf("path calls = %#v", fake.CallPathCalls)
	}
	if len(fake.CallHotspotCalls) != 1 || fake.CallHotspotCalls[0] != (CallHotspotsCall{ProjectID: "p1", Limit: 10}) {
		t.Fatalf("hotspot calls = %#v", fake.CallHotspotCalls)
	}
}
