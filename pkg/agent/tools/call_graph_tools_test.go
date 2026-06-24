package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetCallersToolUsesCallGraphReader(t *testing.T) {
	fake := &memstore.CallGraphFake{
		CallersFunc: func(_ context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
			return []query.CallerInfo{{ID: projectID, Name: functionID, Depth: maxDepth}}, nil
		},
	}
	tool := &GetCallersTool{CallGraph: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "function_id": "fn1", "max_depth": 4})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	callers, ok := got.([]query.CallerInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.CallerInfo", got)
	}
	if len(callers) != 1 || callers[0].Name != "fn1" || callers[0].Depth != 4 {
		t.Fatalf("callers = %#v, want scripted caller", callers)
	}
	if len(fake.CallersCalls) != 1 || fake.CallersCalls[0] != (memstore.CallersCall{ProjectID: "p1", FunctionID: "fn1", MaxDepth: 4}) {
		t.Fatalf("calls = %#v, want p1/fn1/4", fake.CallersCalls)
	}
}

func TestGetCalleesToolUsesCallGraphReader(t *testing.T) {
	fake := &memstore.CallGraphFake{
		CalleesFunc: func(_ context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
			return []query.CallerInfo{{ID: functionID, Name: projectID, Depth: maxDepth}}, nil
		},
	}
	tool := &GetCalleesTool{CallGraph: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "function_id": "fn1", "max_depth": 2})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	callees, ok := got.([]query.CallerInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.CallerInfo", got)
	}
	if len(callees) != 1 || callees[0].ID != "fn1" || callees[0].Depth != 2 {
		t.Fatalf("callees = %#v, want scripted callee", callees)
	}
	if len(fake.CalleesCalls) != 1 || fake.CalleesCalls[0] != (memstore.CalleesCall{ProjectID: "p1", FunctionID: "fn1", MaxDepth: 2}) {
		t.Fatalf("calls = %#v, want p1/fn1/2", fake.CalleesCalls)
	}
}

func TestGetCallPathToolUsesCallGraphReader(t *testing.T) {
	fake := &memstore.CallGraphFake{
		CallPathFunc: func(_ context.Context, projectID, fromID, toID string, maxDepth int) (*query.CallPath, error) {
			return &query.CallPath{
				Found: true,
				Path:  []query.EntitySummary{{ID: fromID}, {ID: projectID}, {ID: toID}},
				Depth: maxDepth,
			}, nil
		},
	}
	tool := &GetCallPathTool{CallGraph: fake}

	got, err := tool.Execute(context.Background(), map[string]any{
		"project_id": "p1",
		"from_id":    "from",
		"to_id":      "to",
		"max_depth":  6,
	})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	path, ok := got.(*query.CallPath)
	if !ok {
		t.Fatalf("Execute returned %T, want *query.CallPath", got)
	}
	if !path.Found || len(path.Path) != 3 || path.Depth != 6 {
		t.Fatalf("path = %#v, want scripted path", path)
	}
	if len(fake.CallPathCalls) != 1 || fake.CallPathCalls[0] != (memstore.CallPathCall{
		ProjectID: "p1", FromID: "from", ToID: "to", MaxDepth: 6,
	}) {
		t.Fatalf("calls = %#v, want p1/from/to/6", fake.CallPathCalls)
	}
}

func TestGetCallHotspotsToolUsesCallGraphReader(t *testing.T) {
	fake := &memstore.CallGraphFake{
		CallHotspotsFunc: func(_ context.Context, projectID string, limit int) ([]query.HotspotEntry, error) {
			return []query.HotspotEntry{{ID: projectID, Name: "Serve", Count: limit}}, nil
		},
	}
	tool := &GetCallHotspotsTool{CallGraph: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "limit": 8})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	hotspots, ok := got.([]query.HotspotEntry)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.HotspotEntry", got)
	}
	if len(hotspots) != 1 || hotspots[0].Count != 8 {
		t.Fatalf("hotspots = %#v, want scripted hotspot", hotspots)
	}
	if len(fake.CallHotspotCalls) != 1 || fake.CallHotspotCalls[0] != (memstore.CallHotspotsCall{ProjectID: "p1", Limit: 8}) {
		t.Fatalf("calls = %#v, want p1/8", fake.CallHotspotCalls)
	}
}

func TestCallGraphToolsReturnConfiguredError(t *testing.T) {
	tests := []struct {
		name string
		run  func() error
	}{
		{
			name: "get_callers",
			run: func() error {
				_, err := (&GetCallersTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "function_id": "fn1"})
				return err
			},
		},
		{
			name: "get_callees",
			run: func() error {
				_, err := (&GetCalleesTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "function_id": "fn1"})
				return err
			},
		},
		{
			name: "get_call_path",
			run: func() error {
				_, err := (&GetCallPathTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "from_id": "from", "to_id": "to"})
				return err
			},
		},
		{
			name: "get_call_hotspots",
			run: func() error {
				_, err := (&GetCallHotspotsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.run(); err == nil {
				t.Fatalf("Execute returned nil error, want reader configuration error")
			}
		})
	}
}
