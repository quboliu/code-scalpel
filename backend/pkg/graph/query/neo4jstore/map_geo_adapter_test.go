package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestSymbolsByFileGroupsProjectSymbols(t *testing.T) {
	got := symbolsByFile([]query.ProjectSymbol{
		{ID: "s1", File: "a.go"},
		{ID: "s2", File: "b.go"},
		{ID: "s3", File: "a.go"},
	})

	if len(got["a.go"]) != 2 || got["a.go"][0].ID != "s1" || got["a.go"][1].ID != "s3" {
		t.Fatalf("a.go symbols = %+v, want s1/s3", got["a.go"])
	}
	if len(got["b.go"]) != 1 || got["b.go"][0].ID != "s2" {
		t.Fatalf("b.go symbols = %+v, want s2", got["b.go"])
	}
}

func TestMapProjectSymbolsPreservesFields(t *testing.T) {
	got := mapProjectSymbols([]neo4jclient.ProjectSymbol{{
		ID:        "sym1",
		File:      "a.go",
		Kind:      "Function",
		Name:      "Run",
		StartLine: 10,
		EndLine:   20,
	}})

	if len(got) != 1 {
		t.Fatalf("symbols len = %d, want 1", len(got))
	}
	sym := got[0]
	if sym.ID != "sym1" || sym.File != "a.go" || sym.Kind != "Function" ||
		sym.Name != "Run" || sym.StartLine != 10 || sym.EndLine != 20 {
		t.Fatalf("symbol = %+v, want all fields preserved", sym)
	}
}

func TestMapSymbolRelationEdgesPreservesFields(t *testing.T) {
	got := mapSymbolRelationEdges([]neo4jclient.RelEdge{{
		SrcID:   "sym1",
		DstID:   "sym2",
		RelType: "CALLS",
	}})

	if len(got) != 1 {
		t.Fatalf("edges len = %d, want 1", len(got))
	}
	edge := got[0]
	if edge.Source != "sym1" || edge.Target != "sym2" || edge.Type != "CALLS" {
		t.Fatalf("edge = %+v, want all fields preserved", edge)
	}
}
