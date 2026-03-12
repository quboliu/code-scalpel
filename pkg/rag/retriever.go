package rag

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// HybridRetriever combines graph-based and vector-based retrieval.
type HybridRetriever struct {
	neo4jClient       *neo4j.Client
	embeddingProvider generation.EmbeddingProvider
}

// NewHybridRetriever creates a retriever that combines graph and vector search.
func NewHybridRetriever(neo4jClient *neo4j.Client, embeddingProvider generation.EmbeddingProvider) *HybridRetriever {
	return &HybridRetriever{
		neo4jClient:       neo4jClient,
		embeddingProvider: embeddingProvider,
	}
}

// Retrieve performs hybrid retrieval: vector search + graph neighbor expansion.
func (r *HybridRetriever) Retrieve(ctx context.Context, projectID, query string, topK int) ([]RetrievalResult, error) {
	var vectorResults []RetrievalResult
	var graphResults []RetrievalResult

	// Vector retrieval (if embedding provider is available)
	if r.embeddingProvider != nil && r.embeddingProvider.Available() {
		embeddings, err := r.embeddingProvider.Embed(ctx, []string{query})
		if err != nil {
			slog.Warn("embedding generation failed, falling back to graph-only", "error", err)
		} else if len(embeddings) > 0 {
			vsResults, err := r.neo4jClient.VectorSearch(ctx, projectID, embeddings[0], topK)
			if err != nil {
				slog.Warn("vector search failed", "error", err)
			} else {
				for _, vr := range vsResults {
					vectorResults = append(vectorResults, RetrievalResult{
						EntityID:      vr.EntityID,
						Name:          vr.Name,
						QualifiedName: vr.QualifiedName,
						EntityType:    vr.EntityType,
						File:          vr.File,
						StartLine:     vr.StartLine,
						EndLine:       vr.EndLine,
						Score:         vr.Score,
						Source:        "vector",
						Signature:     vr.Signature,
					})
				}
			}
		}
	}

	// Graph neighbor expansion for top vector results
	if len(vectorResults) > 0 {
		topEntityIDs := make([]string, 0, min(5, len(vectorResults)))
		for i := 0; i < len(vectorResults) && i < 5; i++ {
			topEntityIDs = append(topEntityIDs, vectorResults[i].EntityID)
		}

		neighbors, err := r.neo4jClient.GetNeighborEntities(ctx, projectID, topEntityIDs)
		if err != nil {
			slog.Warn("neighbor expansion failed", "error", err)
		} else {
			seen := make(map[string]bool)
			for _, vr := range vectorResults {
				seen[vr.EntityID] = true
			}

			for sourceID, neighborIDs := range neighbors {
				// Find the source's hop distance
				for _, nid := range neighborIDs {
					if seen[nid] {
						continue
					}
					seen[nid] = true
					graphResults = append(graphResults, RetrievalResult{
						EntityID:      nid,
						Source:        "graph",
						GraphDistance: 1,
						Score:         0.5, // base score for graph neighbors
						Relations:     fmt.Sprintf("neighbor of %s", sourceID),
					})
				}
			}
		}
	}

	// Fuse results using RRF
	fused := RRFFuse(vectorResults, graphResults)

	// Limit to topK
	if len(fused) > topK {
		fused = fused[:topK]
	}

	return fused, nil
}
