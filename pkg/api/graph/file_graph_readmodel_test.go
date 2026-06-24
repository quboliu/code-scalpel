package graph

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetFileGraphUsesInjectedFileGraphReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	filePath := "pkg/run.go"
	key := memstore.FileGraphKey(projectID.String(), filePath)
	reader := &memstore.FileGraphFake{
		Results: map[string]*neo4jclient.FileGraphResult{
			key: {
				FilePath:      filePath,
				InternalCount: 1,
				ExternalCount: 1,
				Truncated:     false,
				Nodes: []neo4jclient.FileGraphNode{
					{ID: "n1", Name: "Run", Type: "Function", File: filePath, Internal: true},
					{ID: "n2", Name: "Next", Type: "Function", File: "pkg/next.go", Internal: false},
				},
				Edges: []neo4jclient.FileGraphEdge{{Source: "n1", Target: "n2", Type: "CALLS"}},
			},
		},
		MaxExternals: map[string]int{},
	}
	svc := NewService(db, nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{fileGraph: reader})

	got, err := svc.GetFileGraph(context.Background(), projectID, ownerID, filePath)
	if err != nil {
		t.Fatalf("GetFileGraph returned error: %v", err)
	}
	if got.FilePath != filePath || got.InternalCount != 1 || got.ExternalCount != 1 || got.Truncated {
		t.Fatalf("response metadata = %#v, want injected result metadata", got)
	}
	if len(got.Nodes) != 2 || got.Nodes[0].ID != "n1" || got.Nodes[1].Internal {
		t.Fatalf("nodes = %#v, want injected internal/external nodes", got.Nodes)
	}
	if len(got.Edges) != 1 || got.Edges[0].Type != "CALLS" {
		t.Fatalf("edges = %#v, want injected edge", got.Edges)
	}
	if reader.MaxExternals[key] != 50 {
		t.Fatalf("maxExternal = %d, want 50", reader.MaxExternals[key])
	}
}
