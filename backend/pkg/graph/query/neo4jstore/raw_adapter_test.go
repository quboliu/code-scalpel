package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapCypherQueryResultPreservesRows(t *testing.T) {
	got := mapCypherQueryResult(&neo4jclient.CypherQueryResult{
		Columns: []string{"n", "count"},
		Rows: [][]any{
			{map[string]any{"_labels": []any{"Function"}, "name": "Run"}, 3},
		},
		TotalRows: 1,
	})

	if got == nil {
		t.Fatal("result is nil, want mapped result")
	}
	if len(got.Columns) != 2 || got.Columns[0] != "n" || got.Columns[1] != "count" {
		t.Fatalf("columns = %+v, want mapped columns", got.Columns)
	}
	if len(got.Rows) != 1 || len(got.Rows[0]) != 2 {
		t.Fatalf("rows = %+v, want one two-column row", got.Rows)
	}
	node, ok := got.Rows[0][0].(map[string]any)
	if !ok || node["name"] != "Run" {
		t.Fatalf("row node = %#v, want serialized node map preserved", got.Rows[0][0])
	}
	if got.Rows[0][1] != 3 || got.TotalRows != 1 {
		t.Fatalf("count/total = %v/%d, want 3/1", got.Rows[0][1], got.TotalRows)
	}
}
