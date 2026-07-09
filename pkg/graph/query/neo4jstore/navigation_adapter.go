package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// NavigationAdapter satisfies query.NavigationReader against Neo4j.
type NavigationAdapter struct {
	client *neo4jclient.Client
}

func NewNavigationAdapter(client *neo4jclient.Client) *NavigationAdapter {
	return &NavigationAdapter{client: client}
}

var _ query.NavigationReader = (*NavigationAdapter)(nil)

func (a *NavigationAdapter) ListPackages(ctx context.Context, projectID, filter string) ([]query.PackageSummary, error) {
	packages, err := a.client.ListPackages(ctx, projectID, filter)
	if err != nil {
		return nil, err
	}
	return mapPackageSummaries(packages), nil
}

func (a *NavigationAdapter) ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]query.EntitySummary, error) {
	entities, err := a.client.ListPackageContents(ctx, projectID, packagePath, kind)
	if err != nil {
		return nil, err
	}
	return mapEntitySummaries(entities), nil
}

func (a *NavigationAdapter) EntityDetail(ctx context.Context, projectID, entityID string) (*query.EntityDetail, error) {
	detail, err := a.client.GetEntityDetail(ctx, projectID, entityID)
	if err != nil {
		return nil, err
	}
	if detail == nil {
		return nil, nil
	}
	return &query.EntityDetail{
		EntitySummary: mapEntitySummary(detail.EntitySummary),
		Doc:           detail.Doc,
		Properties:    detail.Properties,
		Methods:       mapEntitySummaries(detail.Methods),
		Fields:        mapEntitySummaries(detail.Fields),
		Implements:    detail.Implements,
		Embeds:        detail.Embeds,
	}, nil
}

func (a *NavigationAdapter) FileDeclarations(ctx context.Context, projectID, filePath string) ([]query.EntitySummary, error) {
	entities, err := a.client.GetFileDeclarations(ctx, projectID, filePath)
	if err != nil {
		return nil, err
	}
	return mapEntitySummaries(entities), nil
}

func mapPackageSummaries(in []neo4jclient.PackageSummary) []query.PackageSummary {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.PackageSummary, 0, len(in))
	for _, item := range in {
		out = append(out, query.PackageSummary{
			Path:          item.Path,
			Name:          item.Name,
			FileCount:     item.FileCount,
			TypeCount:     item.TypeCount,
			FunctionCount: item.FunctionCount,
		})
	}
	return out
}

func mapEntitySummaries(in []neo4jclient.EntitySummary) []query.EntitySummary {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.EntitySummary, 0, len(in))
	for i := range in {
		item := in[i]
		out = append(out, mapEntitySummary(item))
	}
	return out
}

func mapEntitySummary(item neo4jclient.EntitySummary) query.EntitySummary {
	return query.EntitySummary{
		ID:            item.ID,
		Name:          item.Name,
		Kind:          item.Kind,
		QualifiedName: item.QualifiedName,
		File:          item.File,
		StartLine:     item.StartLine,
		EndLine:       item.EndLine,
		StartColumn:   item.StartColumn,
		EndColumn:     item.EndColumn,
		Exported:      item.Exported,
		Signature:     item.Signature,
	}
}
