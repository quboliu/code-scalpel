// Package polyglot provides an internal analyzer adapter for mixed-language repositories.
package polyglot

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/inventory"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/treesitter"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const (
	Language        = "polyglot"
	AnalyzerVersion = "polyglot-orchestrator-v1"
)

// Config controls analyzer selection for the polyglot adapter.
type Config struct {
	Registry  *analyzer.Registry
	Flags     analyzer.EngineFlags
	Fallbacks map[string]analyzer.Analyzer
}

// Analyzer orchestrates language-specific analyzers and merges their IR.
type Analyzer struct {
	registry  *analyzer.Registry
	flags     analyzer.EngineFlags
	fallbacks map[string]analyzer.Analyzer
}

// New constructs a polyglot analyzer.
func New(cfg Config) *Analyzer {
	registry := cfg.Registry
	if registry == nil {
		registry = analyzer.DefaultRegistry
	}
	fallbacks := cfg.Fallbacks
	if fallbacks == nil {
		fallbacks = defaultFallbacks()
	}
	return &Analyzer{
		registry:  registry,
		flags:     cfg.Flags,
		fallbacks: fallbacks,
	}
}

// Language returns the internal analyzer registry key.
func (a *Analyzer) Language() string {
	return Language
}

// SupportedExtensions returns nil because the inventory scanner owns language planning.
func (a *Analyzer) SupportedExtensions() []string {
	return nil
}

// Analyze scans the repository, runs available language analyzers, and merges their IR.
func (a *Analyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	report, err := inventory.Scan(rootDir)
	if err != nil {
		return nil, fmt.Errorf("scan language inventory: %w", err)
	}

	result := &irv1.AnalysisResult{
		Language:        Language,
		AnalyzerVersion: AnalyzerVersion,
		AnalyzedAt:      timestamppb.Now(),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}

	usedIDs := make(map[string]int)
	var totalFiles int64
	var totalLines int64
	for _, language := range plannedLanguages(report) {
		stats := report.Languages[language]
		if stats == nil || stats.Files == 0 {
			continue
		}
		selected := a.selectAnalyzer(language)
		if selected.analyzer == nil {
			continue
		}

		slice, meta, err := a.analyzeLanguage(ctx, rootDir, language, selected)
		if err != nil {
			return nil, err
		}
		if slice == nil {
			continue
		}
		mergeSlice(result, slice, meta, usedIDs)
		totalFiles += stats.Files
		totalLines += stats.LOC
	}

	finalizeMergedResult(result, totalFiles, totalLines, startedAt)
	return result, nil
}

type mergeMetadata struct {
	language       string
	scope          string
	analyzer       string
	fallback       bool
	fallbackFrom   string
	fallbackReason string
}

func mergeSlice(dst, src *irv1.AnalysisResult, meta mergeMetadata, usedIDs map[string]int) {
	idMap := make(map[string]string, len(src.GetNodes()))
	for index, node := range src.GetNodes() {
		if node == nil {
			continue
		}
		clone := proto.Clone(node).(*irv1.Node)
		originalID := clone.GetId()
		if strings.TrimSpace(originalID) == "" {
			originalID = fmt.Sprintf("anonymous-%d", index)
		}
		clone.Id = scopedID(meta.scope, originalID, usedIDs)
		idMap[originalID] = clone.Id
		if clone.Properties == nil {
			clone.Properties = make(map[string]string)
		}
		setDefaultProperty(clone.Properties, "language", meta.language)
		setDefaultProperty(clone.Properties, "source_language", meta.language)
		setDefaultProperty(clone.Properties, "analysis_scope", meta.scope)
		setDefaultProperty(clone.Properties, "analyzer", meta.analyzer)
		setDefaultProperty(clone.Properties, "analyzer_version", src.GetAnalyzerVersion())
		setDefaultProperty(clone.Properties, "provenance", "polyglot_merge")
		setFallbackProperties(clone.Properties, meta)
		dst.Nodes = append(dst.Nodes, clone)
	}

	for _, edge := range src.GetEdges() {
		if edge == nil {
			continue
		}
		clone := proto.Clone(edge).(*irv1.Edge)
		clone.SourceId = remapEndpoint(meta.scope, clone.GetSourceId(), idMap)
		clone.TargetId = remapEndpoint(meta.scope, clone.GetTargetId(), idMap)
		if clone.Properties == nil {
			clone.Properties = make(map[string]string)
		}
		setDefaultProperty(clone.Properties, "language", meta.language)
		setDefaultProperty(clone.Properties, "source_language", meta.language)
		setDefaultProperty(clone.Properties, "analysis_scope", meta.scope)
		setDefaultProperty(clone.Properties, "analyzer", meta.analyzer)
		setDefaultProperty(clone.Properties, "analyzer_version", src.GetAnalyzerVersion())
		setDefaultProperty(clone.Properties, "provenance", "polyglot_merge")
		setFallbackProperties(clone.Properties, meta)
		dst.Edges = append(dst.Edges, clone)
	}
}

func scopedID(scope, id string, usedIDs map[string]int) string {
	base := scope + ":" + id
	count := usedIDs[base]
	usedIDs[base] = count + 1
	if count == 0 {
		return base
	}
	return fmt.Sprintf("%s#%d", base, count+1)
}

func remapEndpoint(scope, id string, idMap map[string]string) string {
	if mapped := idMap[id]; mapped != "" {
		return mapped
	}
	if strings.TrimSpace(id) == "" {
		return ""
	}
	return scope + ":" + id
}

func finalizeMergedResult(result *irv1.AnalysisResult, totalFiles, totalLines int64, startedAt time.Time) {
	duration := time.Since(startedAt).Milliseconds()
	if duration < 0 {
		duration = 0
	}
	result.Metrics = &irv1.AnalysisMetrics{
		TotalFiles:  totalFiles,
		TotalLines:  totalLines,
		TotalNodes:  int64(len(result.GetNodes())),
		TotalEdges:  int64(len(result.GetEdges())),
		DurationMs:  duration,
		NodesByType: countNodesByType(result.GetNodes()),
		EdgesByType: countEdgesByType(result.GetEdges()),
	}
}

type analyzerSelection struct {
	analyzer analyzer.Analyzer
	key      string
	fallback bool
}

func (a *Analyzer) selectAnalyzer(language string) analyzerSelection {
	if a == nil {
		return analyzerSelection{}
	}
	for _, key := range preferredKeys(language, a.flags) {
		if selected, err := a.registry.Get(key); err == nil {
			return analyzerSelection{analyzer: selected, key: key}
		}
	}
	if selected := a.fallbacks[language]; selected != nil {
		return analyzerSelection{analyzer: selected, key: fallbackKey(language), fallback: true}
	}
	return analyzerSelection{}
}

func (a *Analyzer) analyzeLanguage(ctx context.Context, rootDir, language string, selected analyzerSelection) (*irv1.AnalysisResult, mergeMetadata, error) {
	scope := language
	meta := mergeMetadata{
		language: language,
		scope:    scope,
	}

	slice, err := selected.analyzer.Analyze(ctx, rootDir)
	if err == nil {
		meta.analyzer = analyzerName(selected.analyzer, slice)
		return slice, meta, nil
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return nil, meta, fmt.Errorf("analyze %s with %s: %w", language, selected.key, err)
	}

	fallback := a.fallbacks[language]
	if fallback == nil || selected.fallback {
		return nil, meta, fmt.Errorf("analyze %s with %s: %w", language, selected.key, err)
	}

	slog.Warn("polyglot analyzer failed; falling back",
		"language", language,
		"analyzer", selected.key,
		"fallback", fallbackKey(language),
		"error", err)

	fallbackSlice, fallbackErr := fallback.Analyze(ctx, rootDir)
	if fallbackErr != nil {
		return nil, meta, fmt.Errorf("analyze %s with %s failed (%v); fallback %s failed: %w",
			language, selected.key, err, fallbackKey(language), fallbackErr)
	}
	meta.analyzer = analyzerName(fallback, fallbackSlice)
	meta.fallback = true
	meta.fallbackFrom = selected.key
	meta.fallbackReason = err.Error()
	return fallbackSlice, meta, nil
}

func preferredKeys(language string, flags analyzer.EngineFlags) []string {
	switch language {
	case analyzer.LanguageGo:
		return []string{analyzer.LanguageGo}
	case analyzer.LanguageJava:
		keys := make([]string, 0, 3)
		if flags.JavaEngineSoot {
			keys = append(keys, "java-sootup")
		}
		if flags.JavaEngine {
			keys = append(keys, "java-jdt")
		}
		return append(keys, analyzer.LanguageJava)
	case analyzer.LanguageRust:
		keys := make([]string, 0, 3)
		if flags.JoernEngine {
			keys = append(keys, "joern-rust")
		}
		if flags.RustEngine {
			keys = append(keys, "rust-analyzer")
		}
		return append(keys, analyzer.LanguageRust)
	case analyzer.LanguageTypescript, analyzer.LanguageJavascript:
		if flags.TypescriptEngine {
			return []string{"typescript-tsc", language}
		}
		return []string{language}
	case analyzer.LanguagePython:
		if flags.JoernEngine {
			return []string{"joern-python", analyzer.LanguagePython}
		}
		return []string{analyzer.LanguagePython}
	case analyzer.LanguageC:
		if flags.JoernEngine {
			return []string{"joern-c", analyzer.LanguageC}
		}
		return []string{analyzer.LanguageC}
	case analyzer.LanguageCpp:
		if flags.JoernEngine {
			return []string{"joern-cpp", analyzer.LanguageCpp}
		}
		return []string{analyzer.LanguageCpp}
	default:
		return []string{language}
	}
}

func plannedLanguages(report *inventory.Result) []string {
	if report == nil {
		return nil
	}
	languages := make([]string, 0, len(report.Languages))
	for language := range report.Languages {
		languages = append(languages, language)
	}
	sort.Slice(languages, func(i, j int) bool {
		if languages[i] == report.PrimaryLanguage {
			return true
		}
		if languages[j] == report.PrimaryLanguage {
			return false
		}
		if languagePriority(languages[i]) != languagePriority(languages[j]) {
			return languagePriority(languages[i]) < languagePriority(languages[j])
		}
		return languages[i] < languages[j]
	})
	return languages
}

func defaultFallbacks() map[string]analyzer.Analyzer {
	return map[string]analyzer.Analyzer{
		analyzer.LanguageGo:     treesitter.NewGoAnalyzer(),
		analyzer.LanguageJava:   treesitter.NewJavaAnalyzer(),
		analyzer.LanguagePython: treesitter.NewPythonAnalyzer(),
		analyzer.LanguageC:      treesitter.NewCAnalyzer(),
		analyzer.LanguageCpp:    treesitter.NewCppAnalyzer(),
		analyzer.LanguageRust:   treesitter.NewRustAnalyzer(),
	}
}

func analyzerName(selected analyzer.Analyzer, result *irv1.AnalysisResult) string {
	if result != nil && strings.TrimSpace(result.GetAnalyzerVersion()) != "" {
		return result.GetAnalyzerVersion()
	}
	return analyzerKey(selected)
}

func analyzerKey(selected analyzer.Analyzer) string {
	if selected == nil {
		return ""
	}
	return selected.Language()
}

func fallbackKey(language string) string {
	if strings.TrimSpace(language) == "" {
		return "treesitter"
	}
	return "treesitter:" + language
}

func setDefaultProperty(props map[string]string, key, value string) {
	if props == nil || strings.TrimSpace(value) == "" {
		return
	}
	if strings.TrimSpace(props[key]) == "" {
		props[key] = value
	}
}

func setFallbackProperties(props map[string]string, meta mergeMetadata) {
	if props == nil || !meta.fallback {
		return
	}
	props["fallback"] = "true"
	props["fallback_from"] = meta.fallbackFrom
	props["fallback_reason"] = truncateProperty(meta.fallbackReason, 512)
}

func truncateProperty(value string, max int) string {
	value = strings.TrimSpace(value)
	if max <= 0 || len(value) <= max {
		return value
	}
	if max <= 3 {
		return value[:max]
	}
	return value[:max-3] + "..."
}

func countNodesByType(nodes []*irv1.Node) map[string]int64 {
	counts := make(map[string]int64)
	for _, node := range nodes {
		if node == nil {
			continue
		}
		counts[strings.TrimPrefix(node.GetType().String(), "NODE_TYPE_")]++
	}
	return counts
}

func countEdgesByType(edges []*irv1.Edge) map[string]int64 {
	counts := make(map[string]int64)
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		counts[strings.TrimPrefix(edge.GetType().String(), "EDGE_TYPE_")]++
	}
	return counts
}

func languagePriority(language string) int {
	switch language {
	case analyzer.LanguageGo:
		return 0
	case analyzer.LanguageTypescript:
		return 1
	case analyzer.LanguageJavascript:
		return 2
	case analyzer.LanguagePython:
		return 3
	case analyzer.LanguageJava:
		return 4
	case analyzer.LanguageRust:
		return 5
	case analyzer.LanguageCpp:
		return 6
	case analyzer.LanguageC:
		return 7
	default:
		return 1000
	}
}
