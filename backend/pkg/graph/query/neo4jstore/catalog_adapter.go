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

func (a *CatalogAdapter) CatalogSummary(ctx context.Context, projectID string) ([]query.CatalogTypeCount, error) {
	counts, err := a.client.GetCatalogSummary(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapCatalogTypeCounts(counts), nil
}

func (a *CatalogAdapter) CatalogSummaries(ctx context.Context, projectIDs []string) (map[string][]query.CatalogTypeCount, error) {
	summaries, err := a.client.GetCatalogSummaries(ctx, projectIDs)
	if err != nil {
		return nil, err
	}
	result := make(map[string][]query.CatalogTypeCount, len(summaries))
	for id, counts := range summaries {
		result[id] = mapCatalogTypeCounts(counts)
	}
	return result, nil
}

func (a *CatalogAdapter) CatalogEntities(ctx context.Context, projectID, entityType string, page, pageSize int, search string) ([]query.CatalogEntity, int, error) {
	entities, total, err := a.client.GetCatalogEntities(ctx, projectID, entityType, page, pageSize, search)
	if err != nil {
		return nil, 0, err
	}
	return mapCatalogEntities(entities), total, nil
}

func (a *CatalogAdapter) EntityRelations(ctx context.Context, projectID, elementID string, limit int) (*query.CatalogEntityDetail, []query.EntityRelation, error) {
	entity, relations, err := a.client.GetEntityRelations(ctx, projectID, elementID, limit)
	if err != nil {
		return nil, nil, err
	}
	return mapCatalogEntityDetail(entity), mapEntityRelations(relations), nil
}

func mapCatalogTypeCounts(in []neo4jclient.CatalogTypeCount) []query.CatalogTypeCount {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CatalogTypeCount, 0, len(in))
	for _, count := range in {
		out = append(out, query.CatalogTypeCount{
			Type:  count.Type,
			Count: count.Count,
		})
	}
	return out
}

func mapCatalogEntities(in []neo4jclient.CatalogEntity) []query.CatalogEntity {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CatalogEntity, 0, len(in))
	for _, item := range in {
		out = append(out, query.CatalogEntity{
			ElementID:     item.ElementID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			StartLine:     item.StartLine,
			EndLine:       item.EndLine,
			Properties:    item.Properties,
		})
	}
	return out
}

func mapCatalogEntityDetail(in *neo4jclient.CatalogEntityDetail) *query.CatalogEntityDetail {
	if in == nil {
		return nil
	}
	return &query.CatalogEntityDetail{
		ElementID:     in.ElementID,
		Name:          in.Name,
		QualifiedName: in.QualifiedName,
		Type:          in.Type,
		File:          in.File,
		StartLine:     in.StartLine,
		EndLine:       in.EndLine,
		Properties:    in.Properties,
	}
}

func mapEntityRelations(in []neo4jclient.EntityRelation) []query.EntityRelation {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.EntityRelation, 0, len(in))
	for _, relation := range in {
		out = append(out, query.EntityRelation{
			Direction:           relation.Direction,
			RelationType:        relation.RelationType,
			TargetElementID:     relation.TargetElementID,
			TargetName:          relation.TargetName,
			TargetQualifiedName: relation.TargetQualifiedName,
			TargetType:          relation.TargetType,
			TargetFile:          relation.TargetFile,
		})
	}
	return out
}
