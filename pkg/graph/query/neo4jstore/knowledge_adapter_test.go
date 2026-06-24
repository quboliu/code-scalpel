package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapGraphDataPreservesKnowledgeFacts(t *testing.T) {
	got := mapGraphData(&neo4jclient.GraphData{
		Nodes: []neo4jclient.Node{{
			ID:   "file:pkg/run.go",
			Type: "File",
			Name: "run.go",
			Properties: map[string]any{
				"layout_version": "layout-v1",
				"file":           "pkg/run.go",
			},
		}},
		Edges: []neo4jclient.Edge{{
			Source:     "method:Run",
			Target:     "file:pkg/run.go",
			Type:       "DECLARES",
			Properties: map[string]any{"confidence": 1.0},
		}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped graph data")
	}
	if len(got.Nodes) != 1 {
		t.Fatalf("nodes len = %d, want 1", len(got.Nodes))
	}
	node := got.Nodes[0]
	if node.ID != "file:pkg/run.go" || node.Type != "File" || node.Name != "run.go" {
		t.Fatalf("node = %+v, want stable node fields preserved", node)
	}
	if node.Properties["layout_version"] != "layout-v1" || node.Properties["file"] != "pkg/run.go" {
		t.Fatalf("node properties = %+v, want properties preserved", node.Properties)
	}
	if len(got.Edges) != 1 {
		t.Fatalf("edges len = %d, want 1", len(got.Edges))
	}
	edge := got.Edges[0]
	if edge.Source != "method:Run" || edge.Target != "file:pkg/run.go" || edge.Type != "DECLARES" {
		t.Fatalf("edge = %+v, want stable edge fields preserved", edge)
	}
	if edge.Properties["confidence"] != 1.0 {
		t.Fatalf("edge properties = %+v, want properties preserved", edge.Properties)
	}
}
