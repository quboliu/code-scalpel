package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CodeDisplayAdapter satisfies query.CodeDisplayReader against Neo4j.
type CodeDisplayAdapter struct {
	client *neo4jclient.Client
}

func NewCodeDisplayAdapter(client *neo4jclient.Client) *CodeDisplayAdapter {
	return &CodeDisplayAdapter{client: client}
}

var _ query.CodeDisplayReader = (*CodeDisplayAdapter)(nil)

func (a *CodeDisplayAdapter) ReadCodeDisplayProjection(ctx context.Context, projectID string, budget neo4jclient.CodeDisplayBudget) (*neo4jclient.CodeDisplayProjection, error) {
	return a.client.ReadCodeDisplayProjection(ctx, projectID, budget)
}
