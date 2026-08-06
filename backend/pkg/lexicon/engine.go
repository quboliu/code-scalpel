package lexicon

import (
	"context"
	"fmt"
	"log/slog"
	"time"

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

func (e *Engine) WithSymbolGlossaryOptions(options SymbolGlossaryOptions) *Engine {
	if e != nil {
		e.annotator = NewSymbolAnnotator(options)
	}
	return e
}

func (e *Engine) WithSourceFileProvider(provider SourceFileProvider) *Engine {
	if e != nil && e.extractor != nil {
		e.extractor.WithSourceFileProvider(provider)
	}
	return e
}

func (e *Engine) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (BuildResult, error) {
	started := time.Now()
	moduleCandidates, err := e.extractor.ExtractModuleConceptCandidates(ctx, projectID)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon module candidates extracted",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"candidate_count", len(moduleCandidates),
		"duration", time.Since(started))

	stageStarted := time.Now()
	moduleTerms, moduleBucketCount, quality, err := e.normalizer.Normalize(ctx, moduleCandidates)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon module terms normalized",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"candidate_count", len(moduleCandidates),
		"term_count", len(moduleTerms),
		"bucket_count", moduleBucketCount,
		"fallback_bucket_count", quality.FallbackBucketCount,
		"duration", time.Since(stageStarted))

	stageStarted = time.Now()
	projectCandidates, err := e.extractor.BuildProjectConceptCandidates(ctx, projectID, moduleTerms)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon project candidates built",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"candidate_count", len(projectCandidates),
		"duration", time.Since(stageStarted))

	stageStarted = time.Now()
	projectTerms, projectBucketCount, projectQuality, err := e.normalizer.NormalizeProject(ctx, projectCandidates)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon project terms normalized",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"candidate_count", len(projectCandidates),
		"term_count", len(projectTerms),
		"bucket_count", projectBucketCount,
		"fallback_bucket_count", projectQuality.FallbackBucketCount,
		"duration", time.Since(stageStarted))

	quality.Merge(projectQuality)
	terms := make([]NormalizedTerm, 0, len(moduleTerms)+len(projectTerms))
	terms = append(terms, moduleTerms...)
	terms = append(terms, projectTerms...)
	stageStarted = time.Now()
	written, err := e.store.UpsertConceptTerms(ctx, projectID, analysisVersion, terms)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon concept terms stored",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"term_count", written,
		"duration", time.Since(stageStarted))

	stageStarted = time.Now()
	symbolCandidates, err := e.extractor.ExtractSymbols(ctx, projectID)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon symbol candidates extracted",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"candidate_count", len(symbolCandidates),
		"duration", time.Since(stageStarted))

	stageStarted = time.Now()
	symbols, symbolStats := e.annotator.Annotate(symbolCandidates)
	symbolWritten, err := e.store.UpsertSymbolTerms(ctx, projectID, analysisVersion, symbols)
	if err != nil {
		return BuildResult{}, err
	}
	slog.Info("lexicon symbol terms stored",
		"project_id", projectID,
		"analysis_version", analysisVersion,
		"term_count", symbolWritten,
		"duration", time.Since(stageStarted),
		"total_duration", time.Since(started))
	truncationNotice := ""
	if symbolStats.TruncatedCount > 0 {
		truncationNotice = fmt.Sprintf("符号册已按配置截断：跳过 %d 条候选（file_limit=%d, term_limit=%d）。",
			symbolStats.TruncatedCount, e.annotator.options.FileLimit, e.annotator.options.TermLimit)
		slog.Warn("lexicon symbol glossary truncated",
			"project_id", projectID,
			"analysis_version", analysisVersion,
			"truncated_count", symbolStats.TruncatedCount,
			"file_limit", e.annotator.options.FileLimit,
			"term_limit", e.annotator.options.TermLimit)
	}
	return BuildResult{
		TermCount:              written + symbolWritten,
		CandidateCount:         len(moduleCandidates) + len(projectCandidates),
		BucketCount:            moduleBucketCount + projectBucketCount,
		Provider:               e.normalizer.ProviderName(),
		DroppedTermCount:       quality.DroppedTermCount,
		DroppedTermReasons:     quality.DroppedTermReasons,
		FallbackBucketCount:    quality.FallbackBucketCount,
		FallbackTermCount:      quality.FallbackTermCount,
		FallbackReasons:        quality.FallbackReasons,
		ConceptTermCount:       written,
		SymbolTermCount:        symbolWritten,
		SymbolCandidateCount:   symbolStats.CandidateCount,
		SymbolModuleCount:      symbolStats.ModuleCount,
		SymbolFileCount:        symbolStats.FileCount,
		SymbolTruncatedCount:   symbolStats.TruncatedCount,
		SymbolTruncationNotice: truncationNotice,
	}, nil
}
