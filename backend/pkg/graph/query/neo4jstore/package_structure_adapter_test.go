package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapPackageStructureDataPreservesFields(t *testing.T) {
	got := mapPackageStructureData(&neo4jclient.PackageStructureData{
		PackageName: "pkg/graph",
		Entities: []neo4jclient.PackageEntityNodeData{{
			ID:          "e1",
			Name:        "Service",
			Type:        "Struct",
			MethodCount: 4,
			InCalls:     2,
			OutCalls:    3,
		}},
		Edges: []neo4jclient.PackageInternalEdgeData{{
			Source: "e1",
			Target: "e2",
			Type:   "CALLS",
			Count:  5,
		}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped package structure")
	}
	if got.PackageName != "pkg/graph" {
		t.Fatalf("package name = %q, want pkg/graph", got.PackageName)
	}
	if len(got.Entities) != 1 {
		t.Fatalf("entities len = %d, want 1", len(got.Entities))
	}
	entity := got.Entities[0]
	if entity.ID != "e1" || entity.Name != "Service" || entity.Type != "Struct" ||
		entity.MethodCount != 4 || entity.InCalls != 2 || entity.OutCalls != 3 {
		t.Fatalf("entity = %+v, want all fields preserved", entity)
	}
	if len(got.Edges) != 1 {
		t.Fatalf("edges len = %d, want 1", len(got.Edges))
	}
	edge := got.Edges[0]
	if edge.Source != "e1" || edge.Target != "e2" || edge.Type != "CALLS" || edge.Count != 5 {
		t.Fatalf("edge = %+v, want all fields preserved", edge)
	}
}
