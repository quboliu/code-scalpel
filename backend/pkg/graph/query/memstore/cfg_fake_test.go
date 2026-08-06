package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestCFGFakeReturnsProjectScopedData(t *testing.T) {
	fake := &CFGFake{
		Data: map[string]map[string]query.CFGData{
			"p1": {
				"fn1": {Blocks: []query.CFGBlockRow{{ID: "bb1", Name: "BB1", IsEntry: true}}},
			},
		},
	}

	got, err := fake.FunctionCFG(context.Background(), "p1", "fn1")
	if err != nil {
		t.Fatalf("FunctionCFG returned error: %v", err)
	}
	if len(got.Blocks) != 1 || got.Blocks[0].ID != "bb1" {
		t.Fatalf("FunctionCFG returned %+v, want seeded block", got)
	}

	missing, err := fake.FunctionCFG(context.Background(), "p2", "fn1")
	if err != nil {
		t.Fatalf("missing FunctionCFG returned error: %v", err)
	}
	if len(missing.Blocks) != 0 || len(missing.Edges) != 0 {
		t.Fatalf("missing FunctionCFG returned %+v, want empty CFGData", missing)
	}
}
