package graph

import (
	"encoding/json"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// driveWithPanels runs a sequence of loop events through translateUnifiedEvent with a
// fresh panel accumulator, returning every emitted QA event in order.
func driveWithPanels(t *testing.T, evs []agent.Event) []rag.QAEvent {
	t.Helper()
	svc := &Service{}
	panels := newQAPanels()
	var out []rag.QAEvent
	cb := func(e rag.QAEvent) { out = append(out, e) }
	for _, ev := range evs {
		if svc.translateUnifiedEvent(ev, panels, nil, cb) {
			break
		}
	}
	return out
}

// TestPanelExecuteCypherBackfillsCypherAndGraph asserts that a successful execute_cypher
// step yields a `graph` panel event (from node rows) and folds the table into `done`.
func TestPanelExecuteCypherBackfillsCypherAndGraph(t *testing.T) {
	// execute_cypher tool output: {columns, rows, total_rows}; a row holds a serialized
	// neo4j node (tagged with _labels), exactly as serializeCypherValue produces.
	cypherOut := mustJSON(t, map[string]any{
		"columns": []string{"n"},
		"rows": [][]any{
			{map[string]any{"_labels": []any{"Function"}, "id": "fn-1", "name": "DoWork", "qualified_name": "pkg.DoWork"}},
			{map[string]any{"_labels": []any{"Function"}, "id": "fn-2", "name": "Helper", "qualified_name": "pkg.Helper"}},
		},
		"total_rows": 2,
	})

	out := driveWithPanels(t, []agent.Event{
		{Type: "tool_use", Data: map[string]any{
			"tool_name": "execute_cypher",
			"args":      json.RawMessage(`{"cypher":"MATCH (n:Function) RETURN n"}`),
		}},
		{Type: "step_complete", Data: agent.StepCompleteData{
			ToolName: "execute_cypher", Status: "success", Output: cypherOut, DurationMs: 12,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success", Result: "ans"}},
	})

	// graph panel emitted from the node rows.
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel event, got %+v", out)
	}
	gm := g.Data.(map[string]any)
	nodes := gm["nodes"].([]map[string]any)
	if len(nodes) != 2 {
		t.Fatalf("expected 2 graph nodes, got %d: %+v", len(nodes), nodes)
	}
	if nodes[0]["type"] != "Function" || nodes[0]["name"] != "DoWork" {
		t.Fatalf("graph node shape wrong: %+v", nodes[0])
	}

	// cypher table folded into terminal done.
	done := findType(out, "done")
	if done == nil {
		t.Fatalf("expected done event")
	}
	dm := done.Data.(map[string]any)
	if dm["cypher"] != "MATCH (n:Function) RETURN n" {
		t.Fatalf("done.cypher wrong: %v", dm["cypher"])
	}
	if cols, ok := dm["columns"].([]string); !ok || len(cols) != 1 || cols[0] != "n" {
		t.Fatalf("done.columns wrong: %v", dm["columns"])
	}
	if dm["total_rows"] != 2 {
		t.Fatalf("done.total_rows wrong: %v", dm["total_rows"])
	}
}

// TestPanelSearchEntitiesBackfillsSources asserts that search_entities / list_packages
// results surface as a `retrieval` sources panel, de-duplicated across steps.
func TestPanelSearchEntitiesBackfillsSources(t *testing.T) {
	searchOut := mustJSON(t, []map[string]any{
		{"id": "e1", "name": "Foo", "kind": "Function", "qualified_name": "pkg.Foo", "file": "a.go", "start_line": 10, "end_line": 20},
		{"id": "e2", "name": "Bar", "kind": "Struct", "qualified_name": "pkg.Bar", "file": "b.go"},
	})
	// Second step repeats Foo (same qualified_name) — must not duplicate.
	searchOut2 := mustJSON(t, []map[string]any{
		{"id": "e1", "name": "Foo", "kind": "Function", "qualified_name": "pkg.Foo", "file": "a.go"},
		{"id": "e3", "name": "Baz", "kind": "Interface", "qualified_name": "pkg.Baz", "file": "c.go"},
	})

	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{ToolName: "search_entities", Status: "success", Output: searchOut}},
		{Type: "step_complete", Data: agent.StepCompleteData{ToolName: "search_entities", Status: "success", Output: searchOut2}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})

	// The last retrieval event holds the cumulative, de-duplicated source set.
	var last *rag.QAEvent
	for i := range out {
		if out[i].Type == "retrieval" {
			last = &out[i]
		}
	}
	if last == nil {
		t.Fatalf("expected retrieval panel event, got %+v", out)
	}
	sources := last.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 3 {
		t.Fatalf("expected 3 de-duplicated sources, got %d: %+v", len(sources), sources)
	}
	if sources[0].QualifiedName != "pkg.Foo" || sources[0].EntityType != "Function" || sources[0].StartLine != 10 {
		t.Fatalf("first source mapping wrong: %+v", sources[0])
	}
	if sources[0].Source != "graph" {
		t.Fatalf("expected source tagged graph, got %q", sources[0].Source)
	}
}

// TestPanelListPackagesAsObjectWrapper asserts the object-wrapped tool output shape
// (e.g. {"packages":[...]}) is unwrapped for the sources panel.
func TestPanelListPackagesAsObjectWrapper(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			ToolName: "list_packages", Status: "success",
			Output: mustJSON(t, map[string]any{
				"packages": []map[string]any{
					{"path": "pkg/foo", "name": "foo"},
					{"path": "pkg/bar", "name": "bar"},
				},
			}),
		}},
	})
	r := findType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval from list_packages, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 2 || sources[0].QualifiedName != "pkg/foo" {
		t.Fatalf("package sources wrong: %+v", sources)
	}
}

// TestPanelTruncatedOutputIsSkipped guards the best-effort contract: a non-JSON
// (truncated) tool output must not panic or emit a malformed panel.
func TestPanelTruncatedOutputIsSkipped(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			ToolName: "execute_cypher", Status: "success",
			Output: `{"columns":["n"],"rows":[{"_labels":["Func`, // truncated mid-JSON
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})
	if findType(out, "graph") != nil {
		t.Fatalf("truncated output should not yield a graph panel: %+v", out)
	}
	done := findType(out, "done")
	if done == nil {
		t.Fatalf("expected done event")
	}
	if dm := done.Data.(map[string]any); len(dm) != 0 {
		t.Fatalf("expected empty done on truncated cypher, got %+v", dm)
	}
}

// TestPanelFailedStepEmitsNoPanel guards that a failed tool step contributes no panel data.
func TestPanelFailedStepEmitsNoPanel(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			ToolName: "search_entities", Status: "failed", Output: `{"error":"boom"}`,
		}},
	})
	if findType(out, "retrieval") != nil {
		t.Fatalf("failed step should not emit retrieval: %+v", out)
	}
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return string(b)
}
