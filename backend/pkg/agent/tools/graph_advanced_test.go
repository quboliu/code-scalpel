package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

// These tests are the S-2 payoff: the advanced graph tools are exercised with
// in-memory fakes, no Neo4j — impossible before they were cut onto the seams.

func TestGraphStatisticsTool_DerivesMetrics_NoNeo4j(t *testing.T) {
	const pid = "proj-1"
	tool := &GraphStatisticsTool{Insights: &memstore.InsightFake{
		Stats: map[string]query.GraphStats{
			pid: {
				TotalNodes:  4,
				TotalEdges:  6,
				NodesByType: []query.TypeCount{{Type: "Function", Count: 3}, {Type: "Struct", Count: 1}},
				EdgesByType: []query.TypeCount{{Type: "CALLS", Count: 6}},
			},
		},
	}}

	out, err := tool.Execute(context.Background(), map[string]any{"project_id": pid})
	if err != nil {
		t.Fatalf("execute: %v", err)
	}
	m := out.(map[string]any)
	if m["total_nodes"] != 4 || m["total_edges"] != 6 {
		t.Errorf("totals = %v/%v; want 4/6", m["total_nodes"], m["total_edges"])
	}
	// density = 6 / (4*3) = 0.5 ; avg_degree = 12/4 = 3.00
	if m["density"] != "0.500000" {
		t.Errorf("density = %v; want 0.500000", m["density"])
	}
	if m["avg_degree"] != "3.00" {
		t.Errorf("avg_degree = %v; want 3.00", m["avg_degree"])
	}
	if nbt, ok := m["nodes_by_type"].([]map[string]any); !ok || len(nbt) != 2 {
		t.Errorf("nodes_by_type shape wrong: %v", m["nodes_by_type"])
	}
}

func TestFindAllPathsTool_ShapesPaths_NoNeo4j(t *testing.T) {
	const pid = "proj-1"
	tool := &FindAllPathsTool{Traversal: &memstore.TraversalFake{
		Paths: map[string]map[string][]query.GraphPath{
			pid: {
				"A\x00C": {
					{
						Nodes:     []query.PathNode{{ID: "A", Name: "A"}, {ID: "B", Name: "B"}, {ID: "C", Name: "C"}},
						EdgeTypes: []string{"CALLS", "CALLS"},
						Depth:     2,
					},
				},
			},
		},
	}}

	out, err := tool.Execute(context.Background(), map[string]any{
		"project_id": pid, "from_id": "A", "to_id": "C",
	})
	if err != nil {
		t.Fatalf("execute: %v", err)
	}
	m := out.(map[string]any)
	if m["path_count"] != 1 {
		t.Fatalf("path_count = %v; want 1", m["path_count"])
	}
	paths := m["paths"].([]map[string]any)
	nodes := paths[0]["nodes"].([]map[string]any)
	if len(nodes) != 3 || nodes[0]["id"] != "A" || nodes[2]["id"] != "C" {
		t.Errorf("path nodes wrong: %v", nodes)
	}
	if paths[0]["depth"] != 2 {
		t.Errorf("depth = %v; want 2", paths[0]["depth"])
	}
}
