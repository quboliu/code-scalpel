// Package graded wraps high-fidelity analyzers with structural fallback.
package graded

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/treesitter"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// optionsCapable is the subset of the per-job options analyzer contract that the
// graded wrapper needs to forward. It mirrors worker.OptionsAnalyzer /
// sandbox.OptionsAnalyzer without importing those packages (they depend on
// graded, so importing them here would create a cycle).
type optionsCapable interface {
	AnalyzeWithOptions(ctx context.Context, rootDir string, options json.RawMessage) (*irv1.AnalysisResult, error)
}

// Analyzer tries a primary analyzer first and falls back to a structural
// Tree-sitter adapter when the primary analyzer cannot produce IR.
type Analyzer struct {
	language string
	primary  analyzer.Analyzer
	fallback analyzer.Analyzer
}

// Wrap returns a graded analyzer only when a real structural fallback exists.
func Wrap(primary analyzer.Analyzer, language string) analyzer.Analyzer {
	language = strings.ToLower(strings.TrimSpace(language))
	if primary == nil || language == analyzer.LanguagePolyglot {
		return primary
	}
	if _, ok := primary.(*Analyzer); ok {
		return primary
	}
	fallback := StructuralFallback(language)
	if fallback == nil {
		return primary
	}
	if primary.Language() == fallback.Language() && !shouldWrapSameKey(language) {
		return primary
	}
	return &Analyzer{
		language: language,
		primary:  primary,
		fallback: fallback,
	}
}

func shouldWrapSameKey(language string) bool {
	return language == analyzer.LanguageGo
}

// StructuralFallback constructs a fresh Tree-sitter fallback adapter.
func StructuralFallback(language string) analyzer.Analyzer {
	switch strings.ToLower(strings.TrimSpace(language)) {
	case analyzer.LanguageGo:
		return treesitter.NewGoAnalyzer()
	case analyzer.LanguageJava:
		return treesitter.NewJavaAnalyzer()
	case analyzer.LanguageC:
		return treesitter.NewCAnalyzer()
	case analyzer.LanguageCpp:
		return treesitter.NewCppAnalyzer()
	case analyzer.LanguagePython:
		return treesitter.NewPythonAnalyzer()
	case analyzer.LanguageRust:
		return treesitter.NewRustAnalyzer()
	default:
		return nil
	}
}

// Language returns the primary analyzer key so existing router behavior remains stable.
func (a *Analyzer) Language() string {
	if a == nil {
		return ""
	}
	if a.primary != nil {
		return a.primary.Language()
	}
	return a.language
}

// SupportedExtensions returns the primary analyzer extensions when available.
func (a *Analyzer) SupportedExtensions() []string {
	if a == nil || a.primary == nil {
		return nil
	}
	return a.primary.SupportedExtensions()
}

// Analyze preserves the legacy analyzer interface.
func (a *Analyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	result, _, err := a.AnalyzeWithMetadata(ctx, rootDir)
	return result, err
}

// AnalyzeWithOptions runs the primary analyzer with per-job options while
// preserving the structural fallback: if the options-aware primary fails (and
// the context is not canceled), it degrades to the structural Tree-sitter
// analyzer instead of surfacing an empty graph. This keeps the options path at
// parity with Analyze — dropping the fallback here would be a silent
// degradation for jobs that pass analysis options.
func (a *Analyzer) AnalyzeWithOptions(ctx context.Context, rootDir string, options json.RawMessage) (*irv1.AnalysisResult, error) {
	if a == nil || a.primary == nil {
		return nil, fmt.Errorf("graded analyzer primary is nil")
	}
	optAz, ok := a.primary.(optionsCapable)
	if !ok || len(options) == 0 {
		return a.Analyze(ctx, rootDir)
	}
	result, err := optAz.AnalyzeWithOptions(ctx, rootDir, options)
	if err == nil {
		return result, nil
	}
	if ctx.Err() != nil {
		return nil, err
	}
	fallbackResult, fallbackErr := a.fallback.Analyze(ctx, rootDir)
	if fallbackErr != nil {
		return nil, fmt.Errorf("primary analyzer %s failed (%v); structural fallback failed: %w",
			analyzer.AnalyzerName(a.primary), err, fallbackErr)
	}
	return fallbackResult, nil
}

// AnalyzeWithMetadata reports which fidelity tier produced the returned IR.
func (a *Analyzer) AnalyzeWithMetadata(ctx context.Context, rootDir string) (*irv1.AnalysisResult, analyzer.RunMetadata, error) {
	if a == nil || a.primary == nil {
		meta := analyzer.DefaultRunMetadata("", nil)
		return nil, meta, fmt.Errorf("graded analyzer primary is nil")
	}
	meta := analyzer.DefaultRunMetadata(a.language, a.primary)
	result, primaryMeta, err := runWithMetadata(ctx, a.primary, rootDir, meta)
	if err == nil {
		return result, analyzer.FinalizeRunMetadata(primaryMeta, result, a.language, a.primary), nil
	}

	diagnostic := analyzer.ClassifyAnalysisError(a.language, primaryMeta.Stage, err)
	diagnostic.Analyzer = analyzer.AnalyzerName(a.primary)
	if ctx.Err() != nil || diagnostic.Class == analyzer.FailureCanceled {
		return nil, analyzer.AppendDiagnostic(primaryMeta, diagnostic), err
	}

	fallbackResult, fallbackMeta, fallbackErr := runWithMetadata(ctx, a.fallback, rootDir, analyzer.DefaultRunMetadata(a.language, a.fallback))
	fallbackMeta.Tier = analyzer.FidelityStructural
	fallbackMeta.Stage = analyzer.StageStructuralExtract
	fallbackMeta.Capabilities.Tier = analyzer.FidelityStructural
	fallbackMeta.Capabilities.Partial = true
	fallbackMeta.Capabilities.Notes = append(fallbackMeta.Capabilities.Notes,
		fmt.Sprintf("primary analyzer %s failed; structural fallback used", analyzer.AnalyzerName(a.primary)))
	fallbackMeta = analyzer.AppendDiagnostic(fallbackMeta, diagnostic)
	if fallbackErr != nil {
		fallbackDiagnostic := analyzer.ClassifyAnalysisError(a.language, analyzer.StageStructuralExtract, fallbackErr)
		fallbackDiagnostic.Analyzer = analyzer.AnalyzerName(a.fallback)
		fallbackMeta = analyzer.AppendDiagnostic(fallbackMeta, fallbackDiagnostic)
		return nil, fallbackMeta, fmt.Errorf("primary analyzer failed (%v); structural fallback failed: %w", err, fallbackErr)
	}
	return fallbackResult, analyzer.FinalizeRunMetadata(fallbackMeta, fallbackResult, a.language, a.fallback), nil
}

func runWithMetadata(ctx context.Context, az analyzer.Analyzer, rootDir string, fallbackMeta analyzer.RunMetadata) (*irv1.AnalysisResult, analyzer.RunMetadata, error) {
	if metaAz, ok := az.(analyzer.MetadataAnalyzer); ok {
		return metaAz.AnalyzeWithMetadata(ctx, rootDir)
	}
	result, err := az.Analyze(ctx, rootDir)
	return result, analyzer.FinalizeRunMetadata(fallbackMeta, result, fallbackMeta.Language, az), err
}
