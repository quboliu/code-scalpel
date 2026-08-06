package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapLayoutCommunitiesDataPreservesFields(t *testing.T) {
	got := mapLayoutCommunitiesData(&neo4jclient.LayoutCommunitiesData{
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
	})

	if got == nil {
		t.Fatal("result is nil, want mapped layout communities")
	}
	if got.LayoutVersion != "layout-v1" {
		t.Fatalf("layout version = %q, want layout-v1", got.LayoutVersion)
	}
	if len(got.Communities) != 1 {
		t.Fatalf("communities len = %d, want 1", len(got.Communities))
	}
	community := got.Communities[0]
	if community.ID != "c1" || community.X != 1.5 || community.Y != 2.5 ||
		community.NodeCount != 3 || community.InternalWeight != 4.5 ||
		community.ExternalWeight != 5.5 {
		t.Fatalf("community = %+v, want all fields preserved", community)
	}
	if len(got.Edges) != 1 {
		t.Fatalf("edges len = %d, want 1", len(got.Edges))
	}
	edge := got.Edges[0]
	if edge.CommunityA != "c1" || edge.CommunityB != "c2" ||
		edge.SemanticClass != "CALLS" || edge.EdgeCount != 7 {
		t.Fatalf("edge = %+v, want all fields preserved", edge)
	}
}
