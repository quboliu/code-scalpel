// Package memstore is the in-memory adapter for the pkg/graph/query seams, used by
// tests so retrieval/fusion logic runs without a live Neo4j. It is the SECOND
// adapter behind the seams (the first is neo4jstore) — two adapters make the seam
// real rather than hypothetical.
package memstore

import (
	"context"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// SearchFake is a scriptable in-memory query.SearchReader. Tests seed per-project
// vector/fulltext hits and a neighbor adjacency, then assert how a caller (e.g. the
// RAG retriever) fuses them — with no database. It enforces the seam's contract:
// project scoping (only the requested project's data is visible), descending-Score
// ordering, and topK capping.
type SearchFake struct {
	// Vector[projectID] = hits returned for any VectorSearch on that project.
	Vector map[string][]query.EntityHit
	// Fulltext[projectID] = hits returned for any FulltextSearch on that project.
	Fulltext map[string][]query.EntityHit
	// Adjacency[projectID][entityID] = 1-hop neighbor entity IDs.
	Adjacency map[string]map[string][]string
}

var _ query.SearchReader = (*SearchFake)(nil)

func (f *SearchFake) VectorSearch(_ context.Context, projectID string, _ []float32, topK int) ([]query.EntityHit, error) {
	return capByScore(f.Vector[projectID], topK), nil
}

func (f *SearchFake) FulltextSearch(_ context.Context, projectID string, _ string, topK int) ([]query.EntityHit, error) {
	return capByScore(f.Fulltext[projectID], topK), nil
}

func (f *SearchFake) Neighbors(_ context.Context, projectID string, entityIDs []string) (map[string][]string, error) {
	out := make(map[string][]string)
	adj := f.Adjacency[projectID]
	for _, id := range entityIDs {
		if ns, ok := adj[id]; ok {
			out[id] = ns
		}
	}
	return out, nil
}

// capByScore copies, sorts by descending Score (the seam's ordering invariant), and
// caps to topK (<=0 = no cap).
func capByScore(hits []query.EntityHit, topK int) []query.EntityHit {
	if len(hits) == 0 {
		return nil
	}
	out := make([]query.EntityHit, len(hits))
	copy(out, hits)
	sort.SliceStable(out, func(i, j int) bool { return out[i].Score > out[j].Score })
	if topK > 0 && len(out) > topK {
		out = out[:topK]
	}
	return out
}
