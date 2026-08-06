package neo4jstore

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func mapPackageStructureData(in *neo4jclient.PackageStructureData) *query.PackageStructureData {
	if in == nil {
		return nil
	}
	return &query.PackageStructureData{
		PackageName: in.PackageName,
		Entities:    mapPackageStructureEntities(in.Entities),
		Edges:       mapPackageStructureEdges(in.Edges),
	}
}

func mapPackageStructureEntities(in []neo4jclient.PackageEntityNodeData) []query.PackageEntityNodeData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.PackageEntityNodeData, 0, len(in))
	for _, item := range in {
		out = append(out, query.PackageEntityNodeData{
			ID:          item.ID,
			Name:        item.Name,
			Type:        item.Type,
			MethodCount: item.MethodCount,
			InCalls:     item.InCalls,
			OutCalls:    item.OutCalls,
		})
	}
	return out
}

func mapPackageStructureEdges(in []neo4jclient.PackageInternalEdgeData) []query.PackageInternalEdgeData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.PackageInternalEdgeData, 0, len(in))
	for _, item := range in {
		out = append(out, query.PackageInternalEdgeData{
			Source: item.Source,
			Target: item.Target,
			Type:   item.Type,
			Count:  item.Count,
		})
	}
	return out
}
