package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestCodeDisplayFakeReturnsProjectScopedProjection(t *testing.T) {
	fake := &CodeDisplayFake{
		Projections: map[string]*query.CodeDisplayProjection{
			"p1": {Nodes: []query.GraphNode{{ID: "file:a.go", Type: "File"}}},
		},
	}

	got, err := fake.ReadCodeDisplayProjection(context.Background(), "p1", query.DefaultCodeDisplayBudget())
	if err != nil {
		t.Fatalf("ReadCodeDisplayProjection returned error: %v", err)
	}
	if got == nil || len(got.Nodes) != 1 || got.Nodes[0].ID != "file:a.go" {
		t.Fatalf("ReadCodeDisplayProjection returned %+v, want seeded projection", got)
	}

	missing, err := fake.ReadCodeDisplayProjection(context.Background(), "p2", query.DefaultCodeDisplayBudget())
	if err != nil {
		t.Fatalf("missing ReadCodeDisplayProjection returned error: %v", err)
	}
	if missing != nil {
		t.Fatalf("missing ReadCodeDisplayProjection returned %+v, want nil", missing)
	}
}
