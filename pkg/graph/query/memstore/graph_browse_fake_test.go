package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestGraphBrowseFakeReturnsProjectScopedGraph(t *testing.T) {
	key := ProjectGraphKey{ProjectID: "p1", MaxNodes: 10}
	graph := &query.GraphData{Nodes: []query.GraphNode{{ID: "n1", Type: "File"}}}
	fake := &GraphBrowseFake{ProjectGraphs: map[ProjectGraphKey]*query.GraphData{key: graph}}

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

func TestGraphBrowseFakeReturnsSubgraphByEntityIDsAndRecordsCall(t *testing.T) {
	key := SubgraphByEntityIDsKey("p1", []string{"b", "a"})
	graph := &query.GraphData{Edges: []query.GraphEdge{{Source: "a", Target: "b", Type: "CALLS"}}}
	fake := &GraphBrowseFake{SubgraphsByEntityIDs: map[string]*query.GraphData{key: graph}}

	got, err := fake.SubgraphByEntityIDs(context.Background(), "p1", []string{"a", "b"})
	if err != nil {
		t.Fatalf("SubgraphByEntityIDs returned error: %v", err)
	}
	if got != graph {
		t.Fatalf("SubgraphByEntityIDs returned %#v, want seeded graph", got)
	}
	if len(fake.SubgraphEntityIDCalls) != 1 || fake.SubgraphEntityIDCalls[0].ProjectID != "p1" {
		t.Fatalf("calls = %#v, want one project-scoped call", fake.SubgraphEntityIDCalls)
	}
	if ids := fake.SubgraphEntityIDCalls[0].EntityIDs; len(ids) != 2 || ids[0] != "a" || ids[1] != "b" {
		t.Fatalf("entity ids = %#v, want original call order", ids)
	}
}

func TestGraphBrowseFakeReturnsSubgraphByNamesAndRecordsCall(t *testing.T) {
	key := SubgraphByNamesKey("p1", []string{"Beta", "Alpha"})
	graph := &query.GraphData{Nodes: []query.GraphNode{{ID: "n1", Type: "Function", Name: "Alpha"}}}
	fake := &GraphBrowseFake{SubgraphsByNames: map[string]*query.GraphData{key: graph}}

	got, err := fake.SubgraphByNames(context.Background(), "p1", []string{"Alpha", "Beta"})
	if err != nil {
		t.Fatalf("SubgraphByNames returned error: %v", err)
	}
	if got != graph {
		t.Fatalf("SubgraphByNames returned %#v, want seeded graph", got)
	}
	if len(fake.SubgraphByNameCalls) != 1 || fake.SubgraphByNameCalls[0].ProjectID != "p1" {
		t.Fatalf("calls = %#v, want one project-scoped call", fake.SubgraphByNameCalls)
	}
	if names := fake.SubgraphByNameCalls[0].Names; len(names) != 2 || names[0] != "Alpha" || names[1] != "Beta" {
		t.Fatalf("names = %#v, want original call order", names)
	}
}
