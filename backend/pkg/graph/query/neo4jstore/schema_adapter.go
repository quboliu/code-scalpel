package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// GraphSchemaAdapter satisfies query.GraphSchemaReader against Neo4j.
type GraphSchemaAdapter struct {
	client *neo4jclient.Client
}

func NewGraphSchemaAdapter(client *neo4jclient.Client) *GraphSchemaAdapter {
	return &GraphSchemaAdapter{client: client}
}

var _ query.GraphSchemaReader = (*GraphSchemaAdapter)(nil)

func (a *GraphSchemaAdapter) GraphSchema(ctx context.Context, projectID string) (string, error) {
	return a.client.GetGraphSchema(ctx, projectID)
}
