package memstore

import (
	"context"
	"errors"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestKnowledgeFakeReturnsProjectScopedFacts(t *testing.T) {
	facts := &neo4jclient.GraphData{Nodes: []neo4jclient.Node{{ID: "file:one", Type: "File"}}}
	fake := &KnowledgeFake{
		Facts:    map[string]*neo4jclient.GraphData{"p1": facts},
		MaxNodes: map[string]int{},
	}

	got, err := fake.ReadKnowledgeFacts(context.Background(), "p1", 123)
	if err != nil {
		t.Fatalf("ReadKnowledgeFacts returned error: %v", err)
	}
	if got != facts {
		t.Fatalf("ReadKnowledgeFacts returned %#v, want seeded facts", got)
	}
	if fake.MaxNodes["p1"] != 123 {
		t.Fatalf("recorded maxNodes = %d, want 123", fake.MaxNodes["p1"])
	}
}

func TestKnowledgeFakeReturnsProjectScopedErrors(t *testing.T) {
	wantErr := errors.New("boom")
	fake := &KnowledgeFake{Errors: map[string]error{"p1": wantErr}}

	_, err := fake.ReadKnowledgeFacts(context.Background(), "p1", 10)
	if !errors.Is(err, wantErr) {
		t.Fatalf("ReadKnowledgeFacts err = %v, want %v", err, wantErr)
	}
}
