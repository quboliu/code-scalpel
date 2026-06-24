package memstore

import (
	"context"
	"fmt"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CatalogEntitiesKey addresses one catalog page in CatalogFake.
type CatalogEntitiesKey struct {
	ProjectID  string
	EntityType string
	Page       int
	PageSize   int
	Search     string
}

// EntityRelationsValue stores the entity header and relationship rows for one
// entity detail request.
type EntityRelationsValue struct {
	Entity    *neo4jclient.CatalogEntityDetail
	Relations []neo4jclient.EntityRelation
}

// CatalogFake is an in-memory query.CatalogReader for Graph service tests.
type CatalogFake struct {
	Summaries       map[string][]neo4jclient.CatalogTypeCount
	SummaryErrors   map[string]error
	Entities        map[CatalogEntitiesKey][]neo4jclient.CatalogEntity
	EntityTotals    map[CatalogEntitiesKey]int
	EntitiesErrors  map[CatalogEntitiesKey]error
	Relations       map[string]EntityRelationsValue
	RelationsErrors map[string]error
	Limits          map[string]int
}

var _ query.CatalogReader = (*CatalogFake)(nil)

func (f *CatalogFake) CatalogSummary(_ context.Context, projectID string) ([]neo4jclient.CatalogTypeCount, error) {
	if f == nil {
		return nil, nil
	}
	if err := f.SummaryErrors[projectID]; err != nil {
		return nil, err
	}
	return f.Summaries[projectID], nil
}

func (f *CatalogFake) CatalogEntities(_ context.Context, projectID, entityType string, page, pageSize int, search string) ([]neo4jclient.CatalogEntity, int, error) {
	if f == nil {
		return nil, 0, nil
	}
	key := CatalogEntitiesKey{ProjectID: projectID, EntityType: entityType, Page: page, PageSize: pageSize, Search: search}
	if err := f.EntitiesErrors[key]; err != nil {
		return nil, 0, err
	}
	return f.Entities[key], f.EntityTotals[key], nil
}

func (f *CatalogFake) EntityRelations(_ context.Context, projectID, elementID string, limit int) (*neo4jclient.CatalogEntityDetail, []neo4jclient.EntityRelation, error) {
	if f == nil {
		return nil, nil, nil
	}
	key := CatalogRelationKey(projectID, elementID)
	if f.Limits != nil {
		f.Limits[key] = limit
	}
	if err := f.RelationsErrors[key]; err != nil {
		return nil, nil, err
	}
	value := f.Relations[key]
	return value.Entity, value.Relations, nil
}

func CatalogRelationKey(projectID, elementID string) string {
	return fmt.Sprintf("%s:%s", projectID, elementID)
}
