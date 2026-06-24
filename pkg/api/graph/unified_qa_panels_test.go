package graph

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// driveWithPanels runs a sequence of loop events through translateUnifiedEvent with a
// fresh panel accumulator, returning every emitted QA event in order. The panel inputs
// are the *concrete typed* tool results, exactly as the loop now carries them on
// StepCompleteData.Result — never re-serialized JSON.
func driveWithPanels(t *testing.T, evs []agent.Event, opts ...func(*qaPanels)) []rag.QAEvent {
	t.Helper()
	svc := &Service{}
	panels := newQAPanels()
	for _, o := range opts {
		o(panels)
	}
	var out []rag.QAEvent
	cb := func(e rag.QAEvent) { out = append(out, e) }
	for _, ev := range evs {
		if svc.translateUnifiedEvent(ev, uuid.Nil, panels, nil, cb) {
			break
		}
	}
	return out
}

// TestPanelSearchEntitiesBackfillsSources asserts that []query.EntitySummary tool
// results surface as a `retrieval` sources panel, de-duplicated across steps.
func TestPanelSearchEntitiesBackfillsSources(t *testing.T) {
	step1 := []query.EntitySummary{
		{ID: "e1", Name: "Foo", Kind: "Function", QualifiedName: "pkg.Foo", File: "a.go", StartLine: 10, EndLine: 20},
		{ID: "e2", Name: "Bar", Kind: "Struct", QualifiedName: "pkg.Bar", File: "b.go"},
	}
	// Second step repeats Foo (same id/qualified_name) — must not duplicate.
	step2 := []query.EntitySummary{
		{ID: "e1", Name: "Foo", Kind: "Function", QualifiedName: "pkg.Foo", File: "a.go"},
		{ID: "e3", Name: "Baz", Kind: "Interface", QualifiedName: "pkg.Baz", File: "c.go"},
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{StepType: "act", ToolName: "search_entities", Status: "success", Result: step1}},
		{Type: "step_complete", Data: agent.StepCompleteData{StepType: "act", ToolName: "search_entities", Status: "success", Result: step2}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})

	last := lastOfType(out, "retrieval")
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

func TestPanelSearchEntitiesBackfillsGraphNodes(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "search_entities", Status: "success",
			Result: []query.EntitySummary{
				{ID: "e1", Name: "Foo", Kind: "Function", QualifiedName: "pkg.Foo", File: "a.go", StartLine: 10},
				{ID: "e2", Name: "Bar", Kind: "Struct", QualifiedName: "pkg.Bar", File: "b.go"},
			},
		}},
	})

	last := lastOfType(out, "retrieval")
	if last == nil {
		t.Fatalf("expected retrieval panel event, got %+v", out)
	}
	sources := last.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 2 {
		t.Fatalf("expected 2 sources, got %d: %+v", len(sources), sources)
	}
	if sources[0].QualifiedName != "pkg.Foo" || sources[0].EntityType != "Function" || sources[0].StartLine != 10 {
		t.Fatalf("first source mapping wrong: %+v", sources[0])
	}
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel from query entity summaries, got %+v", out)
	}
	nodes := g.Data.(map[string]any)["nodes"].([]map[string]any)
	if len(nodes) != 2 || nodes[0]["id"] != "e1" || nodes[0]["type"] != "Function" {
		t.Fatalf("graph nodes wrong: %+v", nodes)
	}
}

// TestPanelListPackagesBackfillsSources asserts []query.PackageSummary surfaces
// as Package sources keyed by path.
func TestPanelListPackagesBackfillsSources(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "list_packages", Status: "success",
			Result: []query.PackageSummary{
				{Path: "pkg/foo", Name: "foo", FileCount: 3},
				{Path: "pkg/bar", Name: "bar"},
			},
		}},
	})
	r := findType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval from list_packages, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 2 || sources[0].QualifiedName != "pkg/foo" || sources[0].EntityType != "Package" {
		t.Fatalf("package sources wrong: %+v", sources)
	}
}

// TestPanelGetCallersBackfillsSourcesAndNodes asserts []query.CallerInfo produces
// both sources and graph nodes (with the caller element ids collected for edges).
func TestPanelGetCallersBackfillsSourcesAndNodes(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "get_callers", Status: "success",
			Result: []query.CallerInfo{
				{ID: "c1", Name: "Caller1", Kind: "Function", File: "x.go", Depth: 1},
				{ID: "c2", Name: "Caller2", Kind: "Method", File: "y.go", Depth: 2},
			},
		}},
	})
	r := findType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval from get_callers, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 2 || sources[0].Name != "Caller1" || sources[0].EntityType != "Function" {
		t.Fatalf("caller sources wrong: %+v", sources)
	}
	// Two collected entity ids ≥ 2 ⇒ graph emitted (edges best-effort, no subgraph here).
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel from caller nodes, got %+v", out)
	}
	nodes := g.Data.(map[string]any)["nodes"].([]map[string]any)
	if len(nodes) != 2 {
		t.Fatalf("expected 2 graph nodes, got %d: %+v", len(nodes), nodes)
	}
}

func TestPanelImplementationsBackfillsSourcesAndNodes(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "get_implementations", Status: "success",
			Result: []query.ImplementorInfo{
				{TypeID: "t1", TypeName: "Store", Kind: "Struct", File: "store.go", StartLine: 7},
			},
		}},
	})

	r := findType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval from get_implementations, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 1 || sources[0].Name != "Store" || sources[0].EntityType != "Struct" || sources[0].File != "store.go" {
		t.Fatalf("implementor sources wrong: %+v", sources)
	}
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel from implementor nodes, got %+v", out)
	}
	nodes := g.Data.(map[string]any)["nodes"].([]map[string]any)
	if len(nodes) != 1 || nodes[0]["id"] != "t1" || nodes[0]["type"] != "Struct" {
		t.Fatalf("implementor graph nodes wrong: %+v", nodes)
	}
}

func TestPanelInterfacesOfBackfillsSourcesAndNodes(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "get_interfaces_of", Status: "success",
			Result: []query.InterfaceInfo{
				{InterfaceID: "i1", InterfaceName: "Reader", File: "reader.go", MethodCount: 2},
			},
		}},
	})

	r := findType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval from get_interfaces_of, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 1 || sources[0].Name != "Reader" || sources[0].EntityType != "Interface" || sources[0].File != "reader.go" {
		t.Fatalf("interface sources wrong: %+v", sources)
	}
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel from interface nodes, got %+v", out)
	}
	nodes := g.Data.(map[string]any)["nodes"].([]map[string]any)
	if len(nodes) != 1 || nodes[0]["id"] != "i1" || nodes[0]["type"] != "Interface" {
		t.Fatalf("interface graph nodes wrong: %+v", nodes)
	}
}

// TestPanelEdgesViaSubgraphFetcher asserts edges are equivalently migrated: with ≥2
// collected entity ids the panel calls the injected subgraph fetcher (parity with the
// legacy GetSubgraphByEntityIDs path) and folds the returned edges into the graph panel.
func TestPanelEdgesViaSubgraphFetcher(t *testing.T) {
	var gotIDs []string
	fetcher := func(ids []string) (*query.GraphData, error) {
		gotIDs = ids
		return &query.GraphData{
			Nodes: []query.GraphNode{{ID: "c1", Type: "Function", Name: "Caller1"}, {ID: "c2", Type: "Function", Name: "Caller2"}},
			Edges: []query.GraphEdge{{Source: "c1", Target: "c2", Type: "CALLS"}},
		}, nil
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "search_entities", Status: "success",
			Result: []query.EntitySummary{
				{ID: "c1", Name: "Caller1", Kind: "Function"},
				{ID: "c2", Name: "Caller2", Kind: "Function"},
			},
		}},
	}, func(p *qaPanels) { p.subgraph = fetcher })

	if len(gotIDs) != 2 {
		t.Fatalf("expected subgraph fetcher called with 2 entity ids, got %v", gotIDs)
	}
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel, got %+v", out)
	}
	edges := g.Data.(map[string]any)["edges"].([]map[string]any)
	if len(edges) != 1 || edges[0]["source"] != "c1" || edges[0]["target"] != "c2" || edges[0]["type"] != "CALLS" {
		t.Fatalf("expected one CALLS edge from subgraph, got %+v", edges)
	}
}

// TestPanelExecuteCypherBackfillsCypherAndGraph asserts a *query.CypherQueryResult
// yields a `graph` panel (from node rows) and folds the table into the terminal `done`,
// and that the cypher query string from tool_use args rides the done event.
func TestPanelExecuteCypherBackfillsCypherAndGraph(t *testing.T) {
	cypherRes := &query.CypherQueryResult{
		Columns: []string{"n"},
		Rows: [][]any{
			{map[string]any{"_labels": []any{"Function"}, "id": "fn-1", "name": "DoWork", "qualified_name": "pkg.DoWork"}},
			{map[string]any{"_labels": []any{"Function"}, "id": "fn-2", "name": "Helper", "qualified_name": "pkg.Helper"}},
		},
		TotalRows: 2,
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "tool_use", Data: map[string]any{
			"tool_name": "execute_cypher",
			"args":      map[string]any{"cypher": "MATCH (n:Function) RETURN n"},
		}},
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "execute_cypher", Status: "success", Result: cypherRes, DurationMs: 12,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success", Result: "ans"}},
	})

	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel event, got %+v", out)
	}
	nodes := g.Data.(map[string]any)["nodes"].([]map[string]any)
	if len(nodes) != 2 {
		t.Fatalf("expected 2 graph nodes, got %d: %+v", len(nodes), nodes)
	}
	if nodes[0]["type"] != "Function" || nodes[0]["name"] != "DoWork" {
		t.Fatalf("graph node shape wrong: %+v", nodes[0])
	}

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

// TestPanelExecuteCypherRelationshipRowFillsEdges asserts the zero-degradation fix: when a
// cypher query returns relationship objects (MATCH (a)-[r:CALLS]->(b) RETURN a,r,b), the
// serialized relationship cell (tagged _type / _startElementId / _endElementId, the storage
// serializer shape) is parsed into a graph edge with source/target/type
// matching the frontend graph.edges contract. Nodes come from the a/b cells (tagged
// _elementId), so node ids and edge source/target share the elementId space and connect.
func TestPanelExecuteCypherRelationshipRowFillsEdges(t *testing.T) {
	// Real serialized shapes from the raw Cypher storage serializer:
	//   node:         {_labels, _elementId, ...domain props (incl. id)}
	//   relationship: {_type, _elementId, _startElementId, _endElementId, _props}
	nodeA := map[string]any{"_labels": []any{"Entity", "Function"}, "_elementId": "4:proj:1", "id": "fn-a", "name": "DoWork", "qualified_name": "pkg.DoWork"}
	nodeB := map[string]any{"_labels": []any{"Entity", "Function"}, "_elementId": "4:proj:2", "id": "fn-b", "name": "Helper", "qualified_name": "pkg.Helper"}
	rel := map[string]any{"_type": "CALLS", "_elementId": "5:proj:9", "_startElementId": "4:proj:1", "_endElementId": "4:proj:2", "_props": map[string]any{}}

	cypherRes := &query.CypherQueryResult{
		Columns:   []string{"a", "r", "b"},
		Rows:      [][]any{{nodeA, rel, nodeB}},
		TotalRows: 1,
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "tool_use", Data: map[string]any{
			"tool_name": "execute_cypher",
			"args":      map[string]any{"cypher": "MATCH (a)-[r:CALLS]->(b) RETURN a,r,b LIMIT 5"},
		}},
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "execute_cypher", Status: "success", Result: cypherRes, DurationMs: 9,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success", Result: "ans"}},
	})

	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel event, got %+v", out)
	}
	gm := g.Data.(map[string]any)

	// Nodes: two, ids in the elementId space (so edges can connect to them).
	nodes := gm["nodes"].([]map[string]any)
	if len(nodes) != 2 {
		t.Fatalf("expected 2 graph nodes, got %d: %+v", len(nodes), nodes)
	}
	nodeIDs := map[string]bool{}
	for _, n := range nodes {
		nodeIDs[n["id"].(string)] = true
	}
	if !nodeIDs["4:proj:1"] || !nodeIDs["4:proj:2"] {
		t.Fatalf("expected node ids in elementId space, got %+v", nodes)
	}

	// Edges: the relationship row must produce exactly one CALLS edge with source/target =
	// start/end element ids (matching the node ids), NOT edges=null.
	rawEdges, ok := gm["edges"]
	if !ok || rawEdges == nil {
		t.Fatalf("edges missing/null — the degradation is NOT fixed: %+v", gm)
	}
	edges := rawEdges.([]map[string]any)
	if len(edges) != 1 {
		t.Fatalf("expected exactly 1 edge from the relationship row, got %d: %+v", len(edges), edges)
	}
	e := edges[0]
	if e["source"] != "4:proj:1" || e["target"] != "4:proj:2" || e["type"] != "CALLS" {
		t.Fatalf("edge source/target/type wrong: %+v", e)
	}
}

// TestPanelExecuteCypherNodesOnlyTriggersSubgraphEdges asserts the second edge path: a cypher
// query returning only node objects (no relationship column) still gets edges, because the
// nodes' element ids (>=2) feed the injected GetSubgraphByEntityIDs fetcher. This is the
// parity with the legacy graph-enrichment path for pure node-returning queries.
func TestPanelExecuteCypherNodesOnlyTriggersSubgraphEdges(t *testing.T) {
	var gotIDs []string
	fetcher := func(ids []string) (*query.GraphData, error) {
		gotIDs = ids
		return &query.GraphData{
			Edges: []query.GraphEdge{{Source: "4:proj:1", Target: "4:proj:2", Type: "REFERENCES"}},
		}, nil
	}

	cypherRes := &query.CypherQueryResult{
		Columns: []string{"n"},
		Rows: [][]any{
			{map[string]any{"_labels": []any{"Function"}, "_elementId": "4:proj:1", "id": "fn-a", "name": "DoWork"}},
			{map[string]any{"_labels": []any{"Struct"}, "_elementId": "4:proj:2", "id": "st-b", "name": "Config"}},
		},
		TotalRows: 2,
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "execute_cypher", Status: "success", Result: cypherRes,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	}, func(p *qaPanels) { p.subgraph = fetcher })

	if len(gotIDs) != 2 || gotIDs[0] != "4:proj:1" || gotIDs[1] != "4:proj:2" {
		t.Fatalf("expected subgraph fetcher called with the 2 element ids, got %v", gotIDs)
	}
	g := findType(out, "graph")
	if g == nil {
		t.Fatalf("expected graph panel, got %+v", out)
	}
	edges := g.Data.(map[string]any)["edges"].([]map[string]any)
	if len(edges) != 1 || edges[0]["source"] != "4:proj:1" || edges[0]["target"] != "4:proj:2" || edges[0]["type"] != "REFERENCES" {
		t.Fatalf("expected one REFERENCES edge from subgraph over cypher nodes, got %+v", edges)
	}
}

// TestPanelPipelineSynthesizedFromSteps asserts the execution-chain `pipeline` panel is
// synthesized from the real tool steps plus a trailing synthesis step, with usage folded
// in (parity with the legacy execution-chain panel).
func TestPanelPipelineSynthesizedFromSteps(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{StepType: "act", ToolName: "search_entities", Status: "success", DurationMs: 30, Result: []query.EntitySummary{{ID: "e1", Name: "Foo"}}}},
		{Type: "step_complete", Data: agent.StepCompleteData{StepType: "act", ToolName: "get_callers", Status: "success", DurationMs: 40, Result: []query.CallerInfo{{ID: "c1", Name: "C"}}}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})

	pl := findType(out, "pipeline")
	if pl == nil {
		t.Fatalf("expected pipeline panel event, got %+v", out)
	}
	steps := pl.Data.(map[string]any)["steps"].([]map[string]any)
	// 2 tool steps + 1 synthesis step.
	if len(steps) != 3 {
		t.Fatalf("expected 3 pipeline steps, got %d: %+v", len(steps), steps)
	}
	if steps[0]["name"] != "工具: search_entities" || steps[0]["channel"] != "tool" || steps[0]["duration_ms"] != 30 {
		t.Fatalf("first pipeline step wrong: %+v", steps[0])
	}
	if steps[2]["channel"] != "llm" {
		t.Fatalf("expected trailing llm synthesis step, got %+v", steps[2])
	}
}

// TestPanelFailedStepEmitsNoSourcesButRecordsPipeline guards that a failed tool step
// contributes no panel sources/graph (nil typed result) but is still recorded in the
// execution chain.
func TestPanelFailedStepEmitsNoSourcesButRecordsPipeline(t *testing.T) {
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "search_entities", Status: "failed", Output: `{"error":"boom"}`, DurationMs: 5,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})
	if findType(out, "retrieval") != nil {
		t.Fatalf("failed step should not emit retrieval: %+v", out)
	}
	pl := findType(out, "pipeline")
	if pl == nil {
		t.Fatalf("expected pipeline event, got %+v", out)
	}
	steps := pl.Data.(map[string]any)["steps"].([]map[string]any)
	if len(steps) != 2 { // failed tool step + synthesis
		t.Fatalf("expected failed step recorded in chain, got %+v", steps)
	}
}

// TestPanelHybridRetrieveBackfillsSourcesAndRetrievalRows asserts the hybrid_retrieve
// typed result (*rag.HybridRetrieveResult) restores the legacy rag.Pipeline behavior
// (零降级 #1+#2): its fused Results surface as retrieval sources, and its RetrievalMetadata
// maps into the pipeline panel's 向量/关键词/图/RRF rows with the real hit counts + timings.
func TestPanelHybridRetrieveBackfillsSourcesAndRetrievalRows(t *testing.T) {
	hybrid := &rag.HybridRetrieveResult{
		Results: []rag.RetrievalResult{
			{EntityID: "e1", Name: "Authn", QualifiedName: "auth.Authn", EntityType: "Function", File: "auth.go", StartLine: 10, EndLine: 40, Score: 0.42, Source: "hybrid"},
			{EntityID: "e2", Name: "Token", QualifiedName: "auth.Token", EntityType: "Struct", File: "token.go", Source: "vector"},
		},
		Meta: &rag.RetrievalMetadata{
			VectorHits: 3, VectorMs: 18,
			KeywordHits: 5, KeywordMs: 7,
			GraphHits: 2, GraphMs: 4,
			FusedTotal: 8, FusionMs: 1,
		},
	}

	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act", ToolName: "hybrid_retrieve", Status: "success", DurationMs: 30, Result: hybrid,
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})

	// Sources: the fused results, mapped 1:1.
	r := lastOfType(out, "retrieval")
	if r == nil {
		t.Fatalf("expected retrieval panel from hybrid_retrieve, got %+v", out)
	}
	sources := r.Data.(map[string]any)["sources"].([]QASource)
	if len(sources) != 2 {
		t.Fatalf("expected 2 hybrid sources, got %d: %+v", len(sources), sources)
	}
	if sources[0].QualifiedName != "auth.Authn" || sources[0].EntityType != "Function" || sources[0].StartLine != 10 || sources[0].Source != "hybrid" {
		t.Fatalf("first hybrid source mapping wrong: %+v", sources[0])
	}

	// Pipeline retrieval rows: vector / keyword / graph / RRF, with real metrics, ordered
	// ahead of the tool + synthesis steps (parity with legacy rag.Pipeline ordering).
	pl := findType(out, "pipeline")
	if pl == nil {
		t.Fatalf("expected pipeline panel, got %+v", out)
	}
	steps := pl.Data.(map[string]any)["steps"].([]map[string]any)
	// 4 retrieval rows + 1 tool step (hybrid_retrieve) + 1 synthesis row.
	if len(steps) != 6 {
		t.Fatalf("expected 6 pipeline steps (4 retrieval + tool + llm), got %d: %+v", len(steps), steps)
	}
	if steps[0]["channel"] != "vector" || steps[0]["hit_count"] != 3 || steps[0]["duration_ms"] != int64(18) {
		t.Fatalf("vector row wrong: %+v", steps[0])
	}
	if steps[1]["channel"] != "keyword" || steps[1]["hit_count"] != 5 {
		t.Fatalf("keyword row wrong: %+v", steps[1])
	}
	if steps[2]["channel"] != "graph" || steps[2]["hit_count"] != 2 {
		t.Fatalf("graph row wrong: %+v", steps[2])
	}
	if steps[3]["channel"] != "rerank" || steps[3]["hit_count"] != 8 {
		t.Fatalf("RRF fusion row wrong: %+v", steps[3])
	}
	if steps[4]["channel"] != "tool" || steps[4]["name"] != "工具: hybrid_retrieve" {
		t.Fatalf("tool step expected after retrieval rows: %+v", steps[4])
	}
	if steps[5]["channel"] != "llm" {
		t.Fatalf("synthesis row expected last: %+v", steps[5])
	}
}

// TestPanelHybridRetrieveVectorUnavailableSkipsVectorRow asserts the embedding-unavailable
// degradation (零降级 优雅退化): when the retriever skipped the vector leg (VectorHits == 0),
// the pipeline omits the 向量语义检索 row but still shows keyword + graph + RRF — exactly the
// legacy rag.Pipeline behavior when no embedding creds are configured.
func TestPanelHybridRetrieveVectorUnavailableSkipsVectorRow(t *testing.T) {
	hybrid := &rag.HybridRetrieveResult{
		Results: []rag.RetrievalResult{{EntityID: "k1", Name: "Foo", Source: "keyword"}},
		Meta: &rag.RetrievalMetadata{
			VectorHits: 0, VectorMs: 0, // vector leg skipped (no embedding provider)
			KeywordHits: 4, KeywordMs: 6,
			GraphHits: 1, GraphMs: 3,
			FusedTotal: 4, FusionMs: 1,
		},
	}
	out := driveWithPanels(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{StepType: "act", ToolName: "hybrid_retrieve", Status: "success", Result: hybrid}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	})
	pl := findType(out, "pipeline")
	if pl == nil {
		t.Fatalf("expected pipeline panel, got %+v", out)
	}
	steps := pl.Data.(map[string]any)["steps"].([]map[string]any)
	for _, s := range steps {
		if s["channel"] == "vector" {
			t.Fatalf("vector row must be omitted when VectorHits==0, got %+v", steps)
		}
	}
	// keyword + graph + RRF (3 retrieval rows) + tool + llm = 5.
	if len(steps) != 5 {
		t.Fatalf("expected 5 steps (keyword+graph+RRF+tool+llm), got %d: %+v", len(steps), steps)
	}
}

// lastOfType returns the last event of a given type (retrieval is emitted incrementally;
// the last one carries the cumulative source set).
func lastOfType(evs []rag.QAEvent, typ string) *rag.QAEvent {
	var last *rag.QAEvent
	for i := range evs {
		if evs[i].Type == typ {
			last = &evs[i]
		}
	}
	return last
}
