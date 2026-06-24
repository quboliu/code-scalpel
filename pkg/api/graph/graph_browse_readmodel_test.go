package graph

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGraphBrowseMethodsUseInjectedReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	projectKey := memstore.ProjectGraphKey{ProjectID: projectID.String(), MaxNodes: 42}
	structureKey := memstore.PackageStructureKey(projectID.String(), "pkg/graph")
	reader := &memstore.GraphBrowseFake{
		ProjectGraphs: map[memstore.ProjectGraphKey]*query.GraphData{
			projectKey: {
				Nodes: []query.GraphNode{{
					ID:   "file:pkg/graph/service.go",
					Type: "File",
					Name: "service.go",
					Properties: map[string]any{
						"layout_version": "layout-v1",
					},
				}},
				Edges: []query.GraphEdge{{Source: "a", Target: "b", Type: "CALLS"}},
			},
		},
		LayoutData: map[string]*neo4jclient.LayoutCommunitiesData{
			projectID.String(): {
				LayoutVersion: "layout-v1",
				Communities: []neo4jclient.LayoutCommunityData{{
					ID:             "c1",
					X:              1.5,
					Y:              2.5,
					NodeCount:      3,
					InternalWeight: 4.5,
					ExternalWeight: 5.5,
				}},
				Edges: []neo4jclient.LayoutCommunityEdgeData{{
					CommunityA:    "c1",
					CommunityB:    "c2",
					SemanticClass: "CALLS",
					EdgeCount:     7,
				}},
			},
		},
		PackageGraphs: map[string]*neo4jclient.PackageGraphData{
			projectID.String(): {
				Packages: []neo4jclient.PackageNodeData{{
					ID:            "pkg1",
					Name:          "graph",
					QualifiedName: "pkg/graph",
					EntityCount:   10,
				}},
				Edges: []neo4jclient.PackageEdgeData{{Source: "pkg1", Target: "pkg2", CallCount: 9}},
			},
		},
		PackageStructures: map[string]*neo4jclient.PackageStructureData{
			structureKey: {
				PackageName: "pkg/graph",
				Entities: []neo4jclient.PackageEntityNodeData{{
					ID:          "e1",
					Name:        "Service",
					Type:        "Struct",
					MethodCount: 4,
					InCalls:     2,
					OutCalls:    3,
				}},
				Edges: []neo4jclient.PackageInternalEdgeData{{Source: "e1", Target: "e2", Type: "CALLS", Count: 5}},
			},
		},
	}
	svc := NewService(db, config.GraphConfig{}).WithReadModel(serviceTestReadModel{browse: reader})

	graph, err := svc.GetProjectGraph(context.Background(), projectID, ownerID, 42)
	if err != nil {
		t.Fatalf("GetProjectGraph returned error: %v", err)
	}
	if graph.TotalNodes != 1 || graph.TotalEdges != 1 || graph.LayoutVersion != "layout-v1" {
		t.Fatalf("project graph = %#v, want injected graph response", graph)
	}

	layout, err := svc.GetLayoutCommunities(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetLayoutCommunities returned error: %v", err)
	}
	if layout.LayoutVersion != "layout-v1" || len(layout.Communities) != 1 || layout.Communities[0].ID != "c1" || len(layout.CommunityEdges) != 1 {
		t.Fatalf("layout communities = %#v, want injected layout data", layout)
	}

	packages, err := svc.GetPackageGraph(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetPackageGraph returned error: %v", err)
	}
	if len(packages.Packages) != 1 || packages.Packages[0].QualifiedName != "pkg/graph" || len(packages.Edges) != 1 || packages.Edges[0].CallCount != 9 {
		t.Fatalf("package graph = %#v, want injected package graph", packages)
	}

	structure, err := svc.GetPackageStructure(context.Background(), projectID, ownerID, "pkg/graph")
	if err != nil {
		t.Fatalf("GetPackageStructure returned error: %v", err)
	}
	if structure.PackageName != "pkg/graph" || len(structure.Entities) != 1 || structure.Entities[0].MethodCount != 4 || len(structure.Edges) != 1 {
		t.Fatalf("package structure = %#v, want injected package structure", structure)
	}
}
