package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// KnowledgeAdapter satisfies query.KnowledgeReader against Neo4j.
type KnowledgeAdapter struct {
	client *neo4jclient.Client
}

func NewKnowledgeAdapter(client *neo4jclient.Client) *KnowledgeAdapter {
	return &KnowledgeAdapter{client: client}
}

var _ query.KnowledgeReader = (*KnowledgeAdapter)(nil)

func (a *KnowledgeAdapter) ReadKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*query.GraphData, error) {
	result, err := a.client.GetProjectKnowledgeFacts(ctx, projectID, maxNodes)
	if err != nil {
		return nil, err
	}
	return mapGraphData(result), nil
}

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
