package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CodeDisplayAdapter satisfies query.CodeDisplayReader against Neo4j.
type CodeDisplayAdapter struct {
	client *neo4jclient.Client
}

func NewCodeDisplayAdapter(client *neo4jclient.Client) *CodeDisplayAdapter {
	return &CodeDisplayAdapter{client: client}
}

var _ query.CodeDisplayReader = (*CodeDisplayAdapter)(nil)

func (a *CodeDisplayAdapter) ReadCodeDisplayProjection(ctx context.Context, projectID string, budget query.CodeDisplayBudget) (*query.CodeDisplayProjection, error) {
	result, err := a.client.ReadCodeDisplayProjection(ctx, projectID, mapCodeDisplayBudget(budget))
	if err != nil {
		return nil, err
	}
	return mapCodeDisplayProjection(result), nil
}

func mapCodeDisplayBudget(in query.CodeDisplayBudget) neo4jclient.CodeDisplayBudget {
	return neo4jclient.CodeDisplayBudget{
		MaxSymbolsTotal:      in.MaxSymbolsTotal,
		MaxSymbolsPerPackage: in.MaxSymbolsPerPackage,
		MinSymbolsPerPackage: in.MinSymbolsPerPackage,
		PolicyVersion:        in.PolicyVersion,
	}
}

func mapCodeDisplayProjection(in *neo4jclient.CodeDisplayProjection) *query.CodeDisplayProjection {
	if in == nil {
		return nil
	}
	return &query.CodeDisplayProjection{
		Nodes:           mapGraphNodes(in.Nodes),
		RelationEdges:   mapCodeDisplayRelationEdges(in.RelationEdges),
		PackageImports:  mapCodePackageDependencies(in.PackageImports),
		SymbolPackage:   in.SymbolPackage,
		SymbolFile:      in.SymbolFile,
		FilePackage:     in.FilePackage,
		DisplayDegree:   in.DisplayDegree,
		SelectionReason: in.SelectionReason,
		Budget:          mapCodeDisplayBudgetFromNeo4j(in.Budget),
		Truncated:       in.Truncated,
		RoleTotals:      mapCodeProjectionCounts(in.RoleTotals),
		EdgeTotals:      mapCodeProjectionCounts(in.EdgeTotals),
		ImportAvailable: in.ImportAvailable,
	}
}

func mapCodeDisplayBudgetFromNeo4j(in neo4jclient.CodeDisplayBudget) query.CodeDisplayBudget {
	return query.CodeDisplayBudget{
		MaxSymbolsTotal:      in.MaxSymbolsTotal,
		MaxSymbolsPerPackage: in.MaxSymbolsPerPackage,
		MinSymbolsPerPackage: in.MinSymbolsPerPackage,
		PolicyVersion:        in.PolicyVersion,
	}
}

func mapCodeDisplayRelationEdges(in []neo4jclient.RelEdge) []query.GraphEdge {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.GraphEdge, 0, len(in))
	for _, edge := range in {
		out = append(out, query.GraphEdge{
			Source: edge.SrcID,
			Target: edge.DstID,
			Type:   edge.RelType,
		})
	}
	return out
}

func mapCodePackageDependencies(in []neo4jclient.PackageDependency) []query.CodePackageDependency {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CodePackageDependency, 0, len(in))
	for _, dep := range in {
		out = append(out, query.CodePackageDependency{
			SourceID: dep.SourceID,
			TargetID: dep.TargetID,
			Count:    dep.Count,
		})
	}
	return out
}

func mapCodeProjectionCounts(in map[string]neo4jclient.CodeProjectionCount) map[string]query.CodeProjectionCount {
	if len(in) == 0 {
		return nil
	}
	out := make(map[string]query.CodeProjectionCount, len(in))
	for key, count := range in {
		out[key] = query.CodeProjectionCount{
			Available: count.Available,
			Returned:  count.Returned,
		}
	}
	return out
}
