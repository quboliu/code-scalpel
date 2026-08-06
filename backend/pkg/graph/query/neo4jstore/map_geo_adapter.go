package neo4jstore

import (
	"context"
	"sync"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// MapGeoAdapter satisfies query.MapGeoReader against Neo4j. It owns the
// read-policy for Map GeoJSON facts: geometry is required, while symbols,
// relation edges, and membership degrade to nil on read errors.
type MapGeoAdapter struct {
	client *neo4jclient.Client
}

func NewMapGeoAdapter(client *neo4jclient.Client) *MapGeoAdapter {
	return &MapGeoAdapter{client: client}
}

var _ query.MapGeoReader = (*MapGeoAdapter)(nil)

func (a *MapGeoAdapter) LatestMapGeoVersion(ctx context.Context, projectID string) (string, error) {
	return a.client.LatestLayoutVersion(ctx, projectID)
}

func (a *MapGeoAdapter) ReadMapGeoFacts(ctx context.Context, projectID string) (query.MapGeoFacts, error) {
	var (
		result     *layout.Result
		syms       []neo4jclient.ProjectSymbol
		relEdges   []neo4jclient.RelEdge
		membership map[string]string
		geomErr    error
		symsErr    error
		relErr     error
		memErr     error
		wg         sync.WaitGroup
	)

	wg.Add(4)
	go func() { defer wg.Done(); result, _, geomErr = a.client.ReadLayoutGeometry(ctx, projectID) }()
	go func() { defer wg.Done(); syms, symsErr = a.client.ReadProjectSymbols(ctx, projectID) }()
	go func() { defer wg.Done(); relEdges, relErr = a.client.ReadProjectRelEdges(ctx, projectID) }()
	go func() { defer wg.Done(); membership, memErr = a.client.ReadProjectMembership(ctx, projectID) }()
	wg.Wait()

	if geomErr != nil {
		return query.MapGeoFacts{}, geomErr
	}
	if result == nil {
		return query.MapGeoFacts{}, nil
	}
	facts := query.MapGeoFacts{Layout: result}
	if symsErr == nil {
		facts.SymbolsByFile = symbolsByFile(mapProjectSymbols(syms))
	}
	if relErr != nil {
		relEdges = nil
	}
	facts.RelEdges = mapSymbolRelationEdges(relEdges)
	if memErr == nil {
		facts.Membership = membership
	}
	return facts, nil
}

func mapProjectSymbols(in []neo4jclient.ProjectSymbol) []query.ProjectSymbol {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.ProjectSymbol, 0, len(in))
	for _, sym := range in {
		out = append(out, query.ProjectSymbol{
			ID:        sym.ID,
			File:      sym.File,
			Kind:      sym.Kind,
			Name:      sym.Name,
			StartLine: sym.StartLine,
			EndLine:   sym.EndLine,
		})
	}
	return out
}

func mapSymbolRelationEdges(in []neo4jclient.RelEdge) []query.SymbolRelationEdge {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.SymbolRelationEdge, 0, len(in))
	for _, edge := range in {
		out = append(out, query.SymbolRelationEdge{
			Source: edge.SrcID,
			Target: edge.DstID,
			Type:   edge.RelType,
		})
	}
	return out
}

func symbolsByFile(syms []query.ProjectSymbol) map[string][]query.ProjectSymbol {
	if len(syms) == 0 {
		return nil
	}
	out := make(map[string][]query.ProjectSymbol, len(syms))
	for i := range syms {
		out[syms[i].File] = append(out[syms[i].File], syms[i])
	}
	return out
}
