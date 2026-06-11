package graph

import (
	"encoding/json"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestGraphResponsePromotesLayoutFields(t *testing.T) {
	x := 12.5
	y := -7.25
	resp := GraphResponse{
		Nodes: []GraphNode{{
			ID:            "n1",
			Type:          "Function",
			Name:          "fn",
			Properties:    map[string]any{"layout_x": x, "layout_y": y},
			LayoutX:       &x,
			LayoutY:       &y,
			CommunityID:   "c0001",
			LayoutVersion: "v1",
		}},
		Edges:         []neo4jclient.Edge{{Source: "n1", Target: "n2", Type: "CALLS"}},
		TotalNodes:    1,
		TotalEdges:    1,
		GraphVersion:  "v1",
		LayoutVersion: "v1",
	}
	data, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("marshal GraphResponse: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatalf("unmarshal GraphResponse: %v", err)
	}
	if got["graph_version"] != "v1" || got["layout_version"] != "v1" {
		t.Fatalf("versions not promoted: %#v", got)
	}
	nodes := got["nodes"].([]any)
	node := nodes[0].(map[string]any)
	if node["layout_x"] != x || node["layout_y"] != y || node["community_id"] != "c0001" || node["layout_version"] != "v1" {
		t.Fatalf("layout fields not promoted: %#v", node)
	}
}

func TestLayoutCommunitiesResponseShape(t *testing.T) {
	resp := LayoutCommunitiesResponse{
		GraphVersion:  "v2",
		LayoutVersion: "v2",
		Communities: []LayoutCommunity{{
			ID: "c0001", X: 1, Y: 2, NodeCount: 3, InternalWeight: 4, ExternalWeight: 5,
		}},
		CommunityEdges: []LayoutCommunityEdge{{
			CommunityA: "c0001", CommunityB: "c0002", SemanticClass: "call", EdgeCount: 9,
		}},
	}
	data, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("marshal LayoutCommunitiesResponse: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatalf("unmarshal LayoutCommunitiesResponse: %v", err)
	}
	if got["graph_version"] != "v2" || got["layout_version"] != "v2" {
		t.Fatalf("versions missing: %#v", got)
	}
	if len(got["communities"].([]any)) != 1 || len(got["community_edges"].([]any)) != 1 {
		t.Fatalf("community payload shape mismatch: %#v", got)
	}
}
