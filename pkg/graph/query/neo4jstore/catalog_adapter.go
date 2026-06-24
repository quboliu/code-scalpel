package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CatalogAdapter satisfies query.CatalogReader against Neo4j.
type CatalogAdapter struct {
	client *neo4jclient.Client
}

func NewCatalogAdapter(client *neo4jclient.Client) *CatalogAdapter {
	return &CatalogAdapter{client: client}
}

var _ query.CatalogReader = (*CatalogAdapter)(nil)

func (a *CatalogAdapter) CatalogSummary(ctx context.Context, projectID string) ([]neo4jclient.CatalogTypeCount, error) {
	return a.client.GetCatalogSummary(ctx, projectID)
}

func (a *CatalogAdapter) CatalogEntities(ctx context.Context, projectID, entityType string, page, pageSize int, search string) ([]neo4jclient.CatalogEntity, int, error) {
	return a.client.GetCatalogEntities(ctx, projectID, entityType, page, pageSize, search)
}

func (a *CatalogAdapter) EntityRelations(ctx context.Context, projectID, elementID string, limit int) (*neo4jclient.CatalogEntityDetail, []neo4jclient.EntityRelation, error) {
	return a.client.GetEntityRelations(ctx, projectID, elementID, limit)
}
