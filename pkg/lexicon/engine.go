package lexicon

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Engine struct {
	extractor  *Extractor
	normalizer *Normalizer
	store      *Store
}

func NewEngine(db *gorm.DB, graph GraphReader, provider CompletionProvider, model string) *Engine {
	return &Engine{
		extractor:  NewExtractor(db, graph),
		normalizer: NewNormalizer(provider, model),
		store:      NewStore(db),
	}
}

func (e *Engine) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (BuildResult, error) {
	candidates, err := e.extractor.Extract(ctx, projectID)
	if err != nil {
		return BuildResult{}, err
	}
	terms, bucketCount, quality, err := e.normalizer.Normalize(ctx, candidates)
	if err != nil {
		return BuildResult{}, err
	}
	written, err := e.store.UpsertTerms(ctx, projectID, analysisVersion, terms)
	if err != nil {
		return BuildResult{}, err
	}
	return BuildResult{
		TermCount:          written,
		CandidateCount:     len(candidates),
		BucketCount:        bucketCount,
		Provider:           e.normalizer.ProviderName(),
		DroppedTermCount:   quality.DroppedTermCount,
		DroppedTermReasons: quality.DroppedTermReasons,
	}, nil
}
