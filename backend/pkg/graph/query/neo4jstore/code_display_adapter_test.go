package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestMapCodeDisplayBudgetPreservesFields(t *testing.T) {
	got := mapCodeDisplayBudget(query.CodeDisplayBudget{
		MaxSymbolsTotal:      100,
		MaxSymbolsPerPackage: 20,
		MinSymbolsPerPackage: 3,
		PolicyVersion:        "policy-x",
	})

	if got.MaxSymbolsTotal != 100 || got.MaxSymbolsPerPackage != 20 ||
		got.MinSymbolsPerPackage != 3 || got.PolicyVersion != "policy-x" {
		t.Fatalf("budget = %+v, want all fields preserved", got)
	}
}

func TestMapCodeDisplayProjectionPreservesFields(t *testing.T) {
	got := mapCodeDisplayProjection(&neo4jclient.CodeDisplayProjection{
		Nodes: []neo4jclient.Node{{
			ID:         "file:a.go",
			Type:       "File",
			Name:       "a.go",
			Properties: map[string]any{"file": "a.go"},
		}},
		RelationEdges: []neo4jclient.RelEdge{{
			SrcID:   "fn:a",
			DstID:   "fn:b",
			RelType: "CALLS",
		}},
		PackageImports: []neo4jclient.PackageDependency{{
			SourceID: "pkg:a",
			TargetID: "pkg:b",
			Count:    4,
		}},
		SymbolPackage: map[string]string{"fn:a": "pkg:a"},
		SymbolFile:    map[string]string{"fn:a": "file:a.go"},
		FilePackage:   map[string]string{"file:a.go": "pkg:a"},
		DisplayDegree: map[string]int{"fn:a": 2},
		SelectionReason: map[string]string{
			"fn:a": "top_degree",
		},
		Budget: neo4jclient.CodeDisplayBudget{
			MaxSymbolsTotal:      100,
			MaxSymbolsPerPackage: 20,
			MinSymbolsPerPackage: 3,
			PolicyVersion:        "policy-x",
		},
		Truncated: true,
		RoleTotals: map[string]neo4jclient.CodeProjectionCount{
			"symbol": {Available: 10, Returned: 5},
		},
		EdgeTotals: map[string]neo4jclient.CodeProjectionCount{
			"CALLS": {Available: 8, Returned: 4},
		},
		ImportAvailable: 6,
	})

	if got == nil {
		t.Fatal("result is nil, want mapped projection")
	}
	if len(got.Nodes) != 1 || got.Nodes[0].ID != "file:a.go" ||
		got.Nodes[0].Type != "File" || got.Nodes[0].Name != "a.go" ||
		got.Nodes[0].Properties["file"] != "a.go" {
		t.Fatalf("nodes = %+v, want all fields preserved", got.Nodes)
	}
	if len(got.RelationEdges) != 1 ||
		got.RelationEdges[0].Source != "fn:a" ||
		got.RelationEdges[0].Target != "fn:b" ||
		got.RelationEdges[0].Type != "CALLS" {
		t.Fatalf("relation edges = %+v, want mapped source/target/type", got.RelationEdges)
	}
	if len(got.PackageImports) != 1 ||
		got.PackageImports[0].SourceID != "pkg:a" ||
		got.PackageImports[0].TargetID != "pkg:b" ||
		got.PackageImports[0].Count != 4 {
		t.Fatalf("package imports = %+v, want all fields preserved", got.PackageImports)
	}
	if got.SymbolPackage["fn:a"] != "pkg:a" ||
		got.SymbolFile["fn:a"] != "file:a.go" ||
		got.FilePackage["file:a.go"] != "pkg:a" ||
		got.DisplayDegree["fn:a"] != 2 ||
		got.SelectionReason["fn:a"] != "top_degree" {
		t.Fatalf("maps not preserved: %+v", got)
	}
	if got.Budget.MaxSymbolsTotal != 100 ||
		got.Budget.MaxSymbolsPerPackage != 20 ||
		got.Budget.MinSymbolsPerPackage != 3 ||
		got.Budget.PolicyVersion != "policy-x" {
		t.Fatalf("budget = %+v, want all fields preserved", got.Budget)
	}
	if !got.Truncated {
		t.Fatalf("truncated = false, want true")
	}
	if got.RoleTotals["symbol"].Available != 10 ||
		got.RoleTotals["symbol"].Returned != 5 ||
		got.EdgeTotals["CALLS"].Available != 8 ||
		got.EdgeTotals["CALLS"].Returned != 4 ||
		got.ImportAvailable != 6 {
		t.Fatalf("diagnostics = roles %+v edges %+v imports %d, want all fields preserved", got.RoleTotals, got.EdgeTotals, got.ImportAvailable)
	}
}
