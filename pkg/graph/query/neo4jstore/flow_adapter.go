package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type FlowAdapter struct {
	client *neo4jclient.Client
}

func NewFlowAdapter(client *neo4jclient.Client) *FlowAdapter {
	return &FlowAdapter{client: client}
}

var _ query.FlowReader = (*FlowAdapter)(nil)

func (a *FlowAdapter) KeyFlows(ctx context.Context, projectID string, numFlows, maxDepth, maxEdges int) ([]neo4jclient.KeyFlowData, error) {
	return a.client.GetKeyFlows(ctx, projectID, numFlows, maxDepth, maxEdges)
}
