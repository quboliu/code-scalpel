// Package neo4jstore is the production adapter for the pkg/graph/query seams,
// backed by the Neo4j client. It is the place where driver rows are decoded into
// domain shapes — callers never see Neo4j types. (Slice S-1: SearchReader only;
// traversal/insight/raw adapters follow in later slices.)
package neo4jstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// SearchAdapter satisfies query.SearchReader by delegating to the Neo4j client and
// decoding its VectorSearchResult rows into query.EntityHit.
type SearchAdapter struct {
	client *neo4j.Client
}

// NewSearchAdapter wraps a Neo4j client as a query.SearchReader.
func NewSearchAdapter(client *neo4j.Client) *SearchAdapter {
	return &SearchAdapter{client: client}
}

// compile-time assertion that the adapter satisfies the seam.
var _ query.SearchReader = (*SearchAdapter)(nil)

func (a *SearchAdapter) VectorSearch(ctx context.Context, projectID string, embedding []float32, topK int) ([]query.EntityHit, error) {
	rows, err := a.client.VectorSearch(ctx, projectID, embedding, topK)
	if err != nil {
		return nil, err
	}
	return toHits(rows), nil
}

func (a *SearchAdapter) FulltextSearch(ctx context.Context, projectID string, q string, topK int) ([]query.EntityHit, error) {
	rows, err := a.client.FulltextSearch(ctx, projectID, q, topK)
	if err != nil {
		return nil, err
	}
	return toHits(rows), nil
}

func (a *SearchAdapter) Neighbors(ctx context.Context, projectID string, entityIDs []string) (map[string][]string, error) {
	return a.client.GetNeighborEntities(ctx, projectID, entityIDs)
}

// toHits decodes Neo4j-shaped rows into the domain hit shape. This is the single
// place that knows the VectorSearchResult layout; a graph-schema/label change ripples
// here, not into callers.
func toHits(rows []neo4j.VectorSearchResult) []query.EntityHit {
	if len(rows) == 0 {
		return nil
	}
	hits := make([]query.EntityHit, len(rows))
	for i, r := range rows {
		hits[i] = query.EntityHit{
			EntityID:      r.EntityID,
			Name:          r.Name,
			QualifiedName: r.QualifiedName,
			EntityType:    r.EntityType,
			File:          r.File,
			StartLine:     r.StartLine,
			EndLine:       r.EndLine,
			Score:         r.Score,
			Signature:     r.Signature,
		}
	}
	return hits
}
