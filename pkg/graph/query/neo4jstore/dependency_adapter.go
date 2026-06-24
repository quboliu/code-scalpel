package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// DependencyAdapter satisfies query.DependencyReader against Neo4j.
type DependencyAdapter struct {
	client *neo4jclient.Client
}

func NewDependencyAdapter(client *neo4jclient.Client) *DependencyAdapter {
	return &DependencyAdapter{client: client}
}

var _ query.DependencyReader = (*DependencyAdapter)(nil)

func (a *DependencyAdapter) PackageImports(ctx context.Context, projectID, packagePath, direction string) (*query.ImportRelations, error) {
	relations, err := a.client.GetPackageImports(ctx, projectID, packagePath, direction)
	if err != nil {
		return nil, err
	}
	return mapImportRelations(relations), nil
}

func (a *DependencyAdapter) TransitiveDeps(ctx context.Context, projectID, packagePath string, maxDepth int) ([]query.DependencyInfo, error) {
	deps, err := a.client.GetTransitiveDeps(ctx, projectID, packagePath, maxDepth)
	if err != nil {
		return nil, err
	}
	return mapDependencyInfos(deps), nil
}

func (a *DependencyAdapter) CircularDeps(ctx context.Context, projectID string) ([][]string, error) {
	return a.client.DetectCircularDeps(ctx, projectID)
}

func (a *DependencyAdapter) CouplingReport(ctx context.Context, projectID string) ([]query.CouplingInfo, error) {
	report, err := a.client.GetCouplingReport(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapCouplingInfos(report), nil
}

func mapImportRelations(in *neo4jclient.ImportRelations) *query.ImportRelations {
	if in == nil {
		return nil
	}
	return &query.ImportRelations{
		Imports:    mapImportEntries(in.Imports),
		ImportedBy: mapImportEntries(in.ImportedBy),
	}
}

func mapImportEntries(in []neo4jclient.ImportEntry) []query.ImportEntry {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.ImportEntry, 0, len(in))
	for _, item := range in {
		out = append(out, query.ImportEntry{
			Path:  item.Path,
			Alias: item.Alias,
		})
	}
	return out
}

func mapDependencyInfos(in []neo4jclient.CallerInfo) []query.DependencyInfo {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.DependencyInfo, 0, len(in))
	for _, item := range in {
		out = append(out, query.DependencyInfo{
			ID:        item.ID,
			Name:      item.Name,
			Kind:      item.Kind,
			File:      item.File,
			StartLine: item.StartLine,
			Depth:     item.Depth,
		})
	}
	return out
}

func mapCouplingInfos(in []neo4jclient.CouplingInfo) []query.CouplingInfo {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CouplingInfo, 0, len(in))
	for _, item := range in {
		out = append(out, query.CouplingInfo{
			PackagePath:      item.PackagePath,
			AfferentCoupling: item.AfferentCoupling,
			EfferentCoupling: item.EfferentCoupling,
			Instability:      item.Instability,
		})
	}
	return out
}
