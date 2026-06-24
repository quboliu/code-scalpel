package memstore

import (
	"context"
	"errors"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestFileGraphFakeReturnsProjectFileScopedResult(t *testing.T) {
	key := FileGraphKey("p1", "pkg/run.go")
	result := &neo4jclient.FileGraphResult{
		FilePath:      "pkg/run.go",
		InternalCount: 1,
		Nodes:         []neo4jclient.FileGraphNode{{ID: "n1", Name: "Run", Internal: true}},
	}
	fake := &FileGraphFake{
		Results:      map[string]*neo4jclient.FileGraphResult{key: result},
		MaxExternals: map[string]int{},
	}

	got, err := fake.FileGraph(context.Background(), "p1", "pkg/run.go", 50)
	if err != nil {
		t.Fatalf("FileGraph returned error: %v", err)
	}
	if got != result {
		t.Fatalf("FileGraph returned %#v, want seeded result", got)
	}
	if fake.MaxExternals[key] != 50 {
		t.Fatalf("maxExternal = %d, want 50", fake.MaxExternals[key])
	}
}

func TestFileGraphFakeReturnsProjectFileScopedErrors(t *testing.T) {
	wantErr := errors.New("boom")
	fake := &FileGraphFake{Errors: map[string]error{FileGraphKey("p1", "pkg/run.go"): wantErr}}

	_, err := fake.FileGraph(context.Background(), "p1", "pkg/run.go", 50)
	if !errors.Is(err, wantErr) {
		t.Fatalf("FileGraph err = %v, want %v", err, wantErr)
	}
}
