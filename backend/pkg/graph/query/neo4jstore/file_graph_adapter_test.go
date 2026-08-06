package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapFileGraphResultPreservesFields(t *testing.T) {
	got := mapFileGraphResult(&neo4jclient.FileGraphResult{
		FilePath:      "pkg/run.go",
		InternalCount: 1,
		ExternalCount: 2,
		Truncated:     true,
		Nodes: []neo4jclient.FileGraphNode{{
			ID:            "n1",
			StableID:      "function:pkg_run.Run_abcd",
			Name:          "Run",
			QualifiedName: "pkg.Run",
			Type:          "Function",
			File:          "pkg/run.go",
			StartLine:     10,
			EndLine:       20,
			Internal:      true,
		}},
		Edges: []neo4jclient.FileGraphEdge{{
			Source: "n1",
			Target: "n2",
			Type:   "CALLS",
		}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped file graph")
	}
	if got.FilePath != "pkg/run.go" || got.InternalCount != 1 || got.ExternalCount != 2 || !got.Truncated {
		t.Fatalf("metadata = %+v, want mapped metadata", got)
	}
	if len(got.Nodes) != 1 {
		t.Fatalf("nodes len=%d, want 1", len(got.Nodes))
	}
	node := got.Nodes[0]
	if node.ID != "n1" || node.StableID != "function:pkg_run.Run_abcd" ||
		node.Name != "Run" || node.QualifiedName != "pkg.Run" ||
		node.Type != "Function" || node.File != "pkg/run.go" ||
		node.StartLine != 10 || node.EndLine != 20 || !node.Internal {
		t.Fatalf("node = %+v, want all node fields preserved", node)
	}
	if len(got.Edges) != 1 || got.Edges[0].Source != "n1" ||
		got.Edges[0].Target != "n2" || got.Edges[0].Type != "CALLS" {
		t.Fatalf("edges = %+v, want mapped edge", got.Edges)
	}
}
