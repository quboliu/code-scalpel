package neo4jstore

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func mapLayoutCommunitiesData(in *neo4jclient.LayoutCommunitiesData) *query.LayoutCommunitiesData {
	if in == nil {
		return nil
	}
	return &query.LayoutCommunitiesData{
		LayoutVersion: in.LayoutVersion,
		Communities:   mapLayoutCommunities(in.Communities),
		Edges:         mapLayoutCommunityEdges(in.Edges),
	}
}

func mapLayoutCommunities(in []neo4jclient.LayoutCommunityData) []query.LayoutCommunityData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.LayoutCommunityData, 0, len(in))
	for _, item := range in {
		out = append(out, query.LayoutCommunityData{
			ID:             item.ID,
			X:              item.X,
			Y:              item.Y,
			NodeCount:      item.NodeCount,
			InternalWeight: item.InternalWeight,
			ExternalWeight: item.ExternalWeight,
		})
	}
	return out
}

func mapLayoutCommunityEdges(in []neo4jclient.LayoutCommunityEdgeData) []query.LayoutCommunityEdgeData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.LayoutCommunityEdgeData, 0, len(in))
	for _, item := range in {
		out = append(out, query.LayoutCommunityEdgeData{
			CommunityA:    item.CommunityA,
			CommunityB:    item.CommunityB,
			SemanticClass: item.SemanticClass,
			EdgeCount:     item.EdgeCount,
		})
	}
	return out
}
