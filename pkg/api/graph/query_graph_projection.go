package graph

import (
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func graphNodesFromQuery(nodes []query.GraphNode) []GraphNode {
	out := make([]GraphNode, 0, len(nodes))
	for _, n := range nodes {
		out = append(out, graphNodeFromQuery(n))
	}
	return out
}

func graphNodeFromQuery(n query.GraphNode) GraphNode {
	props := n.Properties
	return GraphNode{
		ID:            n.ID,
		Type:          n.Type,
		Name:          n.Name,
		Properties:    props,
		LayoutX:       floatPointerFromAny(props["layout_x"]),
		LayoutY:       floatPointerFromAny(props["layout_y"]),
		CommunityID:   stringFromAny(props["community_id"]),
		LayoutVersion: stringFromAny(props["layout_version"]),
	}
}

func graphEdgesFromQuery(edges []query.GraphEdge) []neo4j.Edge {
	out := make([]neo4j.Edge, 0, len(edges))
	for _, edge := range edges {
		out = append(out, neo4j.Edge{
			Source:     edge.Source,
			Target:     edge.Target,
			Type:       edge.Type,
			Properties: edge.Properties,
		})
	}
	return out
}

func graphNodesAsNeo4j(nodes []query.GraphNode) []neo4j.Node {
	out := make([]neo4j.Node, 0, len(nodes))
	for _, node := range nodes {
		out = append(out, neo4j.Node{
			ID:         node.ID,
			Type:       node.Type,
			Name:       node.Name,
			Properties: node.Properties,
		})
	}
	return out
}

func layoutVersionFromQueryNodes(nodes []query.GraphNode) string {
	version := ""
	for _, n := range nodes {
		v := stringFromAny(n.Properties["layout_version"])
		if v > version {
			version = v
		}
	}
	return version
}
