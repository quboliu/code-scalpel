package rag

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

// fakeEmbedder is a canned generation.EmbeddingProvider — it lets the vector leg of
// Retrieve run without a real embedding service.
type fakeEmbedder struct{}

func (fakeEmbedder) Name() string    { return "fake" }
func (fakeEmbedder) Available() bool { return true }
func (fakeEmbedder) Dimensions() int { return 3 }
func (fakeEmbedder) Embed(_ context.Context, texts []string) ([][]float32, error) {
	out := make([][]float32, len(texts))
	for i := range texts {
		out[i] = []float32{0.1, 0.2, 0.3}
	}
	return out, nil
}

// TestHybridRetriever_ThreeWayFusion_NoNeo4j is the headline of slice S-1: the RAG
// retriever's three-way (vector + keyword + graph) RRF fusion is exercised end to
// end with NO live Neo4j — the SearchReader seam is satisfied by an in-memory fake.
// This was impossible before the seam because retrieval held a concrete graph client.
func TestHybridRetriever_ThreeWayFusion_NoNeo4j(t *testing.T) {
	const pid = "proj-1"
	fake := &memstore.SearchFake{
		Vector: map[string][]query.EntityHit{
			pid: {{EntityID: "A", Name: "A", Score: 0.9}, {EntityID: "B", Name: "B", Score: 0.7}},
		},
		Fulltext: map[string][]query.EntityHit{
			pid: {{EntityID: "B", Name: "B", Score: 5.0}, {EntityID: "C", Name: "C", Score: 4.0}},
		},
		Adjacency: map[string]map[string][]string{
			pid: {"A": {"D"}}, // neighbor expansion of top vector hit A surfaces D
		},
	}

	r := NewHybridRetriever(fake, fakeEmbedder{})

	fused, meta, err := r.Retrieve(context.Background(), pid, "find `B`", 10)
	if err != nil {
		t.Fatalf("retrieve: %v", err)
	}

	if meta.VectorHits != 2 || meta.KeywordHits != 2 || meta.GraphHits != 1 {
		t.Errorf("hit counts = vec %d / kw %d / graph %d; want 2/2/1",
			meta.VectorHits, meta.KeywordHits, meta.GraphHits)
	}
	// B appears in BOTH the vector and keyword channels → highest reciprocal-rank sum.
	if len(fused) == 0 || fused[0].EntityID != "B" {
		t.Fatalf("fused[0] = %v; want top result B (present in two channels)", fused)
	}
	// The graph leg (neighbor expansion) must contribute D, absent from vector/keyword.
	present := map[string]bool{}
	for _, f := range fused {
		present[f.EntityID] = true
	}
	for _, want := range []string{"A", "B", "C", "D"} {
		if !present[want] {
			t.Errorf("fused missing %s; got %v", want, present)
		}
	}
}

// TestHybridRetriever_ProjectScoping confirms the seam's project-scoping invariant:
// querying a project with no seeded data returns nothing, even though another
// project has data in the same fake.
func TestHybridRetriever_ProjectScoping(t *testing.T) {
	fake := &memstore.SearchFake{
		Vector: map[string][]query.EntityHit{
			"proj-1": {{EntityID: "A", Score: 0.9}},
		},
	}
	r := NewHybridRetriever(fake, fakeEmbedder{})

	fused, meta, err := r.Retrieve(context.Background(), "proj-2", "anything", 10)
	if err != nil {
		t.Fatalf("retrieve: %v", err)
	}
	if len(fused) != 0 || meta.VectorHits != 0 {
		t.Errorf("expected empty result for unseeded project, got %d fused / %d vec hits",
			len(fused), meta.VectorHits)
	}
}
