package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestSymbolsByFileGroupsProjectSymbols(t *testing.T) {
	got := symbolsByFile([]neo4jclient.ProjectSymbol{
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
