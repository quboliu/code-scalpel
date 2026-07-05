package generation

import (
	"context"
	"fmt"
	"log/slog"
)

type embeddingStore interface {
	EnsureVectorIndex(ctx context.Context, dimensions int) error
	GetEntityTextsForEmbedding(ctx context.Context, projectID string) (map[string]string, error)
	WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error
}

// AutoEmbedder generates embeddings for entities that don't have them yet
// and writes them to the Neo4j graph database.
type AutoEmbedder struct {
	neo4j    embeddingStore
	provider EmbeddingProvider
}

// NewAutoEmbedder creates an embedding generator backed by the given providers.
func NewAutoEmbedder(neo4j embeddingStore, provider EmbeddingProvider) *AutoEmbedder {
	if provider == nil || !provider.Available() {
		return nil
	}
	return &AutoEmbedder{neo4j: neo4j, provider: provider}
}

// GenerateAndStore creates embeddings for all unembedded entities in a project.
// Returns the number of entities embedded.
func (e *AutoEmbedder) GenerateAndStore(ctx context.Context, projectID string) (int, error) {
	// Ensure vector index exists
	if err := e.neo4j.EnsureVectorIndex(ctx, e.provider.Dimensions()); err != nil {
		return 0, fmt.Errorf("ensure vector index: %w", err)
	}

	// Get entities that need embedding
	entityTexts, err := e.neo4j.GetEntityTextsForEmbedding(ctx, projectID)
	if err != nil {
		return 0, fmt.Errorf("get entity texts: %w", err)
	}
	if len(entityTexts) == 0 {
		return 0, nil
	}

	slog.Info("generating embeddings", "project_id", projectID, "entity_count", len(entityTexts))

	// Process in batches of 100
	const batchSize = 100
	totalEmbedded := 0

	ids := make([]string, 0, len(entityTexts))
	texts := make([]string, 0, len(entityTexts))
	for id, text := range entityTexts {
		ids = append(ids, id)
		texts = append(texts, text)
	}

	for i := 0; i < len(ids); i += batchSize {
		if ctx.Err() != nil {
			return totalEmbedded, ctx.Err()
		}

		end := i + batchSize
		if end > len(ids) {
			end = len(ids)
		}

		batchTexts := texts[i:end]
		batchIDs := ids[i:end]

		vectors, err := e.provider.Embed(ctx, batchTexts)
		if err != nil {
			slog.Warn("embedding batch failed, skipping", "batch_start", i, "error", err)
			continue
		}

		embeddings := make(map[string][]float32, len(batchIDs))
		for j, id := range batchIDs {
			if j < len(vectors) {
				embeddings[id] = vectors[j]
			}
		}

		if err := e.neo4j.WriteEmbeddings(ctx, projectID, embeddings); err != nil {
			slog.Warn("writing embeddings failed, skipping batch", "batch_start", i, "error", err)
			continue
		}

		totalEmbedded += len(embeddings)
	}

	return totalEmbedded, nil
}
