package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestGraphBrowseFakeReturnsProjectScopedGraph(t *testing.T) {
	key := ProjectGraphKey{ProjectID: "p1", MaxNodes: 10}
	graph := &neo4jclient.GraphData{Nodes: []neo4jclient.Node{{ID: "n1", Type: "File"}}}
	fake := &GraphBrowseFake{ProjectGraphs: map[ProjectGraphKey]*neo4jclient.GraphData{key: graph}}

	got, err := fake.ProjectGraph(context.Background(), "p1", 10)
	if err != nil {
		t.Fatalf("ProjectGraph returned error: %v", err)
	}
	if got != graph {
		t.Fatalf("ProjectGraph returned %#v, want seeded graph", got)
	}
}

func TestGraphBrowseFakeReturnsLayoutCommunities(t *testing.T) {
	layout := &neo4jclient.LayoutCommunitiesData{LayoutVersion: "layout-v1"}
	fake := &GraphBrowseFake{LayoutData: map[string]*neo4jclient.LayoutCommunitiesData{"p1": layout}}

	got, err := fake.LayoutCommunities(context.Background(), "p1")
	if err != nil {
		t.Fatalf("LayoutCommunities returned error: %v", err)
	}
	if got != layout {
		t.Fatalf("LayoutCommunities returned %#v, want seeded layout", got)
	}
}

func TestGraphBrowseFakeReturnsPackageGraph(t *testing.T) {
	graph := &neo4jclient.PackageGraphData{Packages: []neo4jclient.PackageNodeData{{ID: "pkg1", Name: "pkg"}}}
	fake := &GraphBrowseFake{PackageGraphs: map[string]*neo4jclient.PackageGraphData{"p1": graph}}

	got, err := fake.PackageGraph(context.Background(), "p1")
	if err != nil {
		t.Fatalf("PackageGraph returned error: %v", err)
	}
	if got != graph {
		t.Fatalf("PackageGraph returned %#v, want seeded package graph", got)
	}
}

func TestGraphBrowseFakeReturnsPackageStructure(t *testing.T) {
	key := PackageStructureKey("p1", "pkg")
	structure := &neo4jclient.PackageStructureData{PackageName: "pkg"}
	fake := &GraphBrowseFake{PackageStructures: map[string]*neo4jclient.PackageStructureData{key: structure}}

	got, err := fake.PackageStructure(context.Background(), "p1", "pkg")
	if err != nil {
		t.Fatalf("PackageStructure returned error: %v", err)
	}
	if got != structure {
		t.Fatalf("PackageStructure returned %#v, want seeded package structure", got)
	}
}
