package diagramsets

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// EmbedProvider abstracts text embedding so the indexer is decoupled from any
// concrete LLM SDK. The minimum surface is the project's existing
// pkg/generation.EmbeddingProvider — see router wiring for how the OpenAI
// client is adapted in.
type EmbedProvider interface {
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Dimensions() int
	Available() bool
}

// Indexer takes one diagram id, recomputes its auto tags + style fingerprint,
// and (optionally, when an embedder is wired) writes content / style vectors
// into diagram_embeddings.
//
// It is intentionally idempotent: calling Index repeatedly converges on the
// same database state — auto-namespace tags are replaced (locked auto tags
// kept), embeddings of the same (kind, model) are upserted.
type Indexer struct {
	db       *gorm.DB
	embedder EmbedProvider
	model    string
}

// NewIndexer returns an Indexer that writes to db. embedder may be nil; in
// that case the indexer still produces tags + persists the style fingerprint
// in the description-free style column, but skips the vector columns. model
// is recorded in diagram_embeddings.model and lets us rebuild embeddings
// after switching providers without losing the old vectors.
func NewIndexer(db *gorm.DB, embedder EmbedProvider, model string) *Indexer {
	if model == "" {
		model = "unknown"
	}
	return &Indexer{db: db, embedder: embedder, model: model}
}

// Index runs the heuristic + embedding pipeline for one diagram. Errors at the
// embedding step are non-fatal — tags still get committed so the diagram is
// at least categorisable before any LLM credentials are configured.
func (ix *Indexer) Index(ctx context.Context, diagramID uuid.UUID) error {
	var diag models.DiagramSet
	if err := ix.db.Where("id = ?", diagramID).First(&diag).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil // diagram was deleted between enqueue and dequeue — drop silently
		}
		return fmt.Errorf("load diagram: %w", err)
	}

	tags := HeuristicTags(diag.Engine, diag.Source)
	if err := ix.writeAutoTags(diagramID, tags); err != nil {
		return fmt.Errorf("write auto tags: %w", err)
	}

	fingerprint := ExtractStyleFingerprint(diag.Engine, diag.Source)
	if ix.embedder == nil || !ix.embedder.Available() {
		return nil
	}

	contentText := buildContentText(&diag, tags)
	if err := ix.writeEmbedding(ctx, diagramID, models.DiagramEmbeddingContent, contentText); err != nil {
		// log via wrapped error; tags already written
		return fmt.Errorf("content embedding: %w", err)
	}
	if err := ix.writeEmbedding(ctx, diagramID, models.DiagramEmbeddingStyle, fingerprint); err != nil {
		return fmt.Errorf("style embedding: %w", err)
	}
	return nil
}

// writeAutoTags replaces the diagram's unlocked auto-namespace tags. Locked
// auto tags are preserved so a future operator pinning a generated tag isn't
// silently overwritten on every re-index.
func (ix *Indexer) writeAutoTags(diagramID uuid.UUID, tags []string) error {
	return ix.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("diagram_id = ? AND namespace = ? AND locked = ?",
			diagramID, models.DiagramTagAuto, false).
			Delete(&models.DiagramTag{}).Error; err != nil {
			return err
		}
		for _, t := range tags {
			row := models.DiagramTag{
				DiagramID: diagramID,
				Namespace: models.DiagramTagAuto,
				Tag:       t,
				Weight:    1.0,
			}
			// Tag is part of the composite primary key, so a tag that already
			// exists in the user namespace will not collide here. A tag that
			// exists as locked-auto from a previous run is already preserved
			// (skipped by the delete above) and the create below would conflict
			// — let it fall through; the transaction commits the rest.
			if err := tx.Create(&row).Error; err != nil {
				// Ignore PK collisions silently; surface other errors.
				if strings.Contains(strings.ToLower(err.Error()), "duplicate") {
					continue
				}
				return err
			}
		}
		return nil
	})
}

func (ix *Indexer) writeEmbedding(ctx context.Context, diagramID uuid.UUID, kind models.DiagramEmbeddingKind, text string) error {
	if strings.TrimSpace(text) == "" {
		return nil
	}
	vecs, err := ix.embedder.Embed(ctx, []string{text})
	if err != nil {
		return err
	}
	if len(vecs) == 0 || len(vecs[0]) == 0 {
		return errors.New("embedder returned empty vector")
	}
	dim := ix.embedder.Dimensions()
	if dim <= 0 {
		dim = len(vecs[0])
	}
	row := models.DiagramEmbedding{
		DiagramID: diagramID,
		Kind:      kind,
		Model:     ix.model,
		Dim:       dim,
		Vector:    pgvector.NewVector(vecs[0]),
	}
	return ix.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("diagram_id = ? AND kind = ? AND model = ?", diagramID, kind, ix.model).
			Delete(&models.DiagramEmbedding{}).Error; err != nil {
			return err
		}
		return tx.Create(&row).Error
	})
}

func buildContentText(d *models.DiagramSet, tags []string) string {
	parts := []string{d.Name}
	if d.Description != "" {
		parts = append(parts, d.Description)
	}
	if len(tags) > 0 {
		parts = append(parts, "tags: "+strings.Join(tags, ", "))
	}
	parts = append(parts, "engine: "+d.Engine)
	return strings.Join(parts, "\n")
}
