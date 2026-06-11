package artifact

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type EnrichmentHandler struct {
	graph      EmbeddingGraph
	provider   EmbeddingProvider
	pageSize   int
	embedBatch int
	semaphore  chan struct{}
}

func NewEnrichmentHandler(graph EmbeddingGraph, provider EmbeddingProvider, maxProviderConcurrency int) *EnrichmentHandler {
	if maxProviderConcurrency < 1 {
		maxProviderConcurrency = 1
	}
	return &EnrichmentHandler{
		graph:      graph,
		provider:   provider,
		pageSize:   defaultLimit,
		embedBatch: 100,
		semaphore:  make(chan struct{}, maxProviderConcurrency),
	}
}

func (h *EnrichmentHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.graph == nil {
		return HandlerResult{}, fmt.Errorf("embedding graph is not configured")
	}
	if h.provider == nil || !h.provider.Available() {
		return HandlerResult{}, fmt.Errorf("embedding provider is not configured")
	}
	if err := h.graph.EnsureVectorIndex(ctx, h.provider.Dimensions()); err != nil {
		return HandlerResult{}, fmt.Errorf("ensure vector index: %w", err)
	}

	projectID := run.ProjectID.String()
	afterID := ""
	total := 0
	pages := 0
	for {
		candidates, err := h.graph.ListEmbeddingCandidates(ctx, projectID, afterID, h.pageSize)
		if err != nil {
			return HandlerResult{}, fmt.Errorf("list embedding candidates: %w", err)
		}
		if len(candidates) == 0 {
			break
		}
		pages++
		afterID = candidates[len(candidates)-1].ID
		for start := 0; start < len(candidates); start += h.embedBatch {
			end := start + h.embedBatch
			if end > len(candidates) {
				end = len(candidates)
			}
			written, err := h.embedAndWrite(ctx, projectID, candidates[start:end])
			if err != nil {
				return HandlerResult{}, err
			}
			total += written
		}
	}

	return HandlerResult{
		Status: models.ArtifactRunStatusSucceeded,
		Meta: map[string]any{
			"embedded_count": total,
			"page_count":     pages,
			"provider":       h.provider.Name(),
		},
	}, nil
}

func (h *EnrichmentHandler) embedAndWrite(ctx context.Context, projectID string, candidates []EmbeddingCandidate) (int, error) {
	if len(candidates) == 0 {
		return 0, nil
	}

	select {
	case h.semaphore <- struct{}{}:
		defer func() { <-h.semaphore }()
	case <-ctx.Done():
		return 0, ctx.Err()
	}

	texts := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		texts = append(texts, candidate.Text)
	}
	vectors, err := h.provider.Embed(ctx, texts)
	if err != nil {
		return 0, fmt.Errorf("embedding batch failed: %w", err)
	}
	if len(vectors) != len(candidates) {
		return 0, fmt.Errorf("embedding provider returned %d vectors for %d texts", len(vectors), len(candidates))
	}

	embeddings := make(map[string][]float32, len(candidates))
	for i, candidate := range candidates {
		if len(vectors[i]) == 0 {
			return 0, fmt.Errorf("embedding provider returned empty vector for entity %s", candidate.ID)
		}
		embeddings[candidate.ID] = vectors[i]
	}
	if err := h.graph.WriteEmbeddings(ctx, projectID, embeddings); err != nil {
		return 0, fmt.Errorf("write embeddings: %w", err)
	}
	return len(embeddings), nil
}

type LexiconHandler struct {
	engine LexiconEngine
}

func NewLexiconHandler(engine LexiconEngine) *LexiconHandler {
	return &LexiconHandler{engine: engine}
}

func (h *LexiconHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.engine == nil {
		return HandlerResult{}, fmt.Errorf("lexicon engine is not configured")
	}
	result, err := h.engine.Build(ctx, run.ProjectID, run.AnalysisVersion)
	if err != nil {
		return HandlerResult{}, err
	}
	return HandlerResult{
		Status:           models.ArtifactRunStatusSucceeded,
		LexiconTermCount: result.TermCount,
		Meta: map[string]any{
			"term_count":      result.TermCount,
			"candidate_count": result.CandidateCount,
			"bucket_count":    result.BucketCount,
			"provider":        result.Provider,
		},
	}, nil
}

func StubHandler(track models.ArtifactTrack) Handler {
	return HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
		slog.Info("artifact track skipped by P1 stub",
			"track", track,
			"project_id", run.ProjectID,
			"analysis_version", run.AnalysisVersion)
		return HandlerResult{
			Status: models.ArtifactRunStatusSkipped,
			Meta: map[string]any{
				"reason":     "p1_stub",
				"track":      string(track),
				"skipped_at": time.Now().UTC().Format(time.RFC3339Nano),
			},
		}, nil
	})
}

func UnavailableLexiconEngine(reason string) LexiconEngine {
	return lexiconEngineFunc(func(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error) {
		return LexiconBuildResult{}, fmt.Errorf("lexicon engine unavailable: %s", reason)
	})
}
