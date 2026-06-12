package lexicon

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Engine struct {
	extractor  *Extractor
	normalizer *Normalizer
	annotator  *SymbolAnnotator
	store      *Store
}

func NewEngine(db *gorm.DB, graph GraphReader, provider CompletionProvider, model string) *Engine {
	return &Engine{
		extractor:  NewExtractor(db, graph),
		normalizer: NewNormalizer(provider, model),
		annotator:  NewSymbolAnnotator(SymbolGlossaryOptions{}),
		store:      NewStore(db),
	}
}

func (e *Engine) WithSourceFileProvider(provider SourceFileProvider) *Engine {
	if e != nil && e.extractor != nil {
		e.extractor.WithSourceFileProvider(provider)
	}
	return e
}

func (e *Engine) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (BuildResult, error) {
	moduleCandidates, err := e.extractor.ExtractModuleConceptCandidates(ctx, projectID)
	if err != nil {
		return BuildResult{}, err
	}
	moduleTerms, moduleBucketCount, quality, err := e.normalizer.Normalize(ctx, moduleCandidates)
	if err != nil {
		return BuildResult{}, err
	}
	projectCandidates, err := e.extractor.BuildProjectConceptCandidates(ctx, projectID, moduleTerms)
	if err != nil {
		return BuildResult{}, err
	}
	projectTerms, projectBucketCount, projectQuality, err := e.normalizer.NormalizeProject(ctx, projectCandidates)
	if err != nil {
		return BuildResult{}, err
	}
	quality.Merge(projectQuality)
	terms := append(moduleTerms, projectTerms...)
	written, err := e.store.UpsertConceptTerms(ctx, projectID, analysisVersion, terms)
	if err != nil {
		return BuildResult{}, err
	}
	symbolCandidates, err := e.extractor.ExtractSymbols(ctx, projectID)
	if err != nil {
		return BuildResult{}, err
	}
	symbols, symbolStats := e.annotator.Annotate(symbolCandidates)
	symbolWritten, err := e.store.UpsertSymbolTerms(ctx, projectID, analysisVersion, symbols)
	if err != nil {
		return BuildResult{}, err
	}
	return BuildResult{
		TermCount:            written + symbolWritten,
		CandidateCount:       len(moduleCandidates) + len(projectCandidates),
		BucketCount:          moduleBucketCount + projectBucketCount,
		Provider:             e.normalizer.ProviderName(),
		DroppedTermCount:     quality.DroppedTermCount,
		DroppedTermReasons:   quality.DroppedTermReasons,
		ConceptTermCount:     written,
		SymbolTermCount:      symbolWritten,
		SymbolCandidateCount: symbolStats.CandidateCount,
		SymbolModuleCount:    symbolStats.ModuleCount,
		SymbolFileCount:      symbolStats.FileCount,
		SymbolTruncatedCount: symbolStats.TruncatedCount,
	}, nil
}
