package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// EntitySearchAdapter satisfies query.EntitySearchReader against Neo4j.
type EntitySearchAdapter struct {
	client *neo4jclient.Client
}

func NewEntitySearchAdapter(client *neo4jclient.Client) *EntitySearchAdapter {
	return &EntitySearchAdapter{client: client}
}

var _ query.EntitySearchReader = (*EntitySearchAdapter)(nil)

func (a *EntitySearchAdapter) SearchEntities(ctx context.Context, projectID, keyword, kind string, limit int) ([]query.EntitySummary, error) {
	entities, err := a.client.SearchEntities(ctx, projectID, keyword, kind, limit)
	if err != nil {
		return nil, err
	}
	return mapEntitySummaries(entities), nil
}
