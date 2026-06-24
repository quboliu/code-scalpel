package neo4jstore

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func mapPackageGraphData(in *neo4jclient.PackageGraphData) *query.PackageGraphData {
	if in == nil {
		return nil
	}
	return &query.PackageGraphData{
		Packages: mapPackageNodes(in.Packages),
		Edges:    mapPackageEdges(in.Edges),
	}
}

func mapPackageNodes(in []neo4jclient.PackageNodeData) []query.PackageNodeData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.PackageNodeData, 0, len(in))
	for _, item := range in {
		out = append(out, query.PackageNodeData{
			ID:             item.ID,
			Name:           item.Name,
			QualifiedName:  item.QualifiedName,
			EntityCount:    item.EntityCount,
			StructCount:    item.StructCount,
			InterfaceCount: item.InterfaceCount,
			FunctionCount:  item.FunctionCount,
			MethodCount:    item.MethodCount,
		})
	}
	return out
}

func mapPackageEdges(in []neo4jclient.PackageEdgeData) []query.PackageEdgeData {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.PackageEdgeData, 0, len(in))
	for _, item := range in {
		out = append(out, query.PackageEdgeData{
			Source:    item.Source,
			Target:    item.Target,
			CallCount: item.CallCount,
		})
	}
	return out
}
