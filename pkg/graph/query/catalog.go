package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// CatalogReader is the graph entity catalog seam. It keeps Graph HTTP service
// off *neo4j.Client while preserving the existing catalog DTOs for this slice.
type CatalogReader interface {
	CatalogSummary(ctx context.Context, projectID string) ([]neo4jclient.CatalogTypeCount, error)
	CatalogEntities(ctx context.Context, projectID, entityType string, page, pageSize int, search string) ([]neo4jclient.CatalogEntity, int, error)
	EntityRelations(ctx context.Context, projectID, elementID string, limit int) (*neo4jclient.CatalogEntityDetail, []neo4jclient.EntityRelation, error)
}
