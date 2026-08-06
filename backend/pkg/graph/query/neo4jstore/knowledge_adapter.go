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
