package neo4jstore

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func mapGraphData(in *neo4jclient.GraphData) *query.GraphData {
	if in == nil {
		return nil
	}
	return &query.GraphData{
		Nodes: mapGraphNodes(in.Nodes),
		Edges: mapGraphEdges(in.Edges),
	}
}

func mapGraphNodes(in []neo4jclient.Node) []query.GraphNode {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.GraphNode, 0, len(in))
	for _, node := range in {
		out = append(out, query.GraphNode{
			ID:         node.ID,
			Type:       node.Type,
			Name:       node.Name,
			Properties: node.Properties,
		})
	}
	return out
}

func mapGraphEdges(in []neo4jclient.Edge) []query.GraphEdge {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.GraphEdge, 0, len(in))
	for _, edge := range in {
		out = append(out, query.GraphEdge{
			Source:     edge.Source,
			Target:     edge.Target,
			Type:       edge.Type,
			Properties: edge.Properties,
		})
	}
	return out
}
