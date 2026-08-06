package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapPackageGraphDataPreservesFields(t *testing.T) {
	got := mapPackageGraphData(&neo4jclient.PackageGraphData{
		Packages: []neo4jclient.PackageNodeData{{
			ID:             "pkg1",
			Name:           "graph",
			QualifiedName:  "pkg/graph",
			EntityCount:    10,
			StructCount:    2,
			InterfaceCount: 3,
			FunctionCount:  4,
			MethodCount:    5,
		}},
		Edges: []neo4jclient.PackageEdgeData{{
			Source:    "pkg1",
			Target:    "pkg2",
			CallCount: 9,
		}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped package graph")
	}
	if len(got.Packages) != 1 {
		t.Fatalf("packages len = %d, want 1", len(got.Packages))
	}
	pkg := got.Packages[0]
	if pkg.ID != "pkg1" || pkg.Name != "graph" || pkg.QualifiedName != "pkg/graph" ||
		pkg.EntityCount != 10 || pkg.StructCount != 2 || pkg.InterfaceCount != 3 ||
		pkg.FunctionCount != 4 || pkg.MethodCount != 5 {
		t.Fatalf("package = %+v, want all fields preserved", pkg)
	}
	if len(got.Edges) != 1 {
		t.Fatalf("edges len = %d, want 1", len(got.Edges))
	}
	edge := got.Edges[0]
	if edge.Source != "pkg1" || edge.Target != "pkg2" || edge.CallCount != 9 {
		t.Fatalf("edge = %+v, want all fields preserved", edge)
	}
}
