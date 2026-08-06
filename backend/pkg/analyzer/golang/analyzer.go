package golang

import (
	"context"
	"encoding/json"
	"fmt"
	"go/token"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// AnalysisOptions holds per-job analysis configuration that can be set via the API.
type AnalysisOptions struct {
	Algorithm    string `json:"algorithm,omitempty"`     // cha, rta, static, vta (default: cha)
	FilterStdlib bool   `json:"filter_stdlib,omitempty"` // filter standard library from call graph
}

// SSAAnalyzer analyzes Go code using go/packages + SSA + callgraph.
type SSAAnalyzer struct {
	extensions []string
	pattern    string
	tests      bool
	algorithm  CallGraphAlgorithm
	version    string
}

// NewSSAAnalyzer creates a Go SSA analyzer with sensible defaults.
func NewSSAAnalyzer() *SSAAnalyzer {
	return &SSAAnalyzer{
		extensions: []string{".go"},
		pattern:    "./...",
		tests:      false,
		algorithm:  AlgorithmCHA,
		version:    "go-ssa",
	}
}

// Language returns the language identifier.
func (a *SSAAnalyzer) Language() string {
	return analyzer.LanguageGo
}

// SupportedExtensions returns file extensions this analyzer handles.
func (a *SSAAnalyzer) SupportedExtensions() []string {
	return a.extensions
}

// Analyze performs SSA + callgraph analysis and converts to IR (uses default options).
func (a *SSAAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	return a.analyzeWithOpts(ctx, rootDir, nil)
}

// AnalyzeWithOptions implements the worker.OptionsAnalyzer interface.
// It parses JSON options and delegates to the internal method.
func (a *SSAAnalyzer) AnalyzeWithOptions(ctx context.Context, rootDir string, rawOpts json.RawMessage) (*irv1.AnalysisResult, error) {
	var opts AnalysisOptions
	if len(rawOpts) > 0 {
		if err := json.Unmarshal(rawOpts, &opts); err != nil {
			return nil, fmt.Errorf("invalid analysis options: %w", err)
		}
	}
	return a.analyzeWithOpts(ctx, rootDir, &opts)
}

// analyzeWithOpts performs SSA + callgraph + CFG analysis with per-job options.
func (a *SSAAnalyzer) analyzeWithOpts(ctx context.Context, rootDir string, opts *AnalysisOptions) (*irv1.AnalysisResult, error) {
	algo := a.algorithm
	var collectorOpts []CollectorOption

	if opts != nil {
		if opts.Algorithm != "" {
			algo = CallGraphAlgorithm(opts.Algorithm)
		}
		if opts.FilterStdlib {
			collectorOpts = append(collectorOpts, WithFilterPrefixes(StdlibPrefixes))
		}
	}

	analysisRoot, patterns, env, err := resolveGoRoot(rootDir)
	if err != nil {
		return nil, err
	}

	stageStart := time.Now()

	pkgs, err := LoadPackages(LoadConfig{
		Context:  ctx,
		Dir:      analysisRoot,
		Pattern:  a.pattern,
		Patterns: choosePatterns(patterns, a.pattern),
		Tests:    a.tests,
		Env:      env,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to load packages: %w", err)
	}
	metrics.AnalysisStageDuration.WithLabelValues("load_packages").Observe(time.Since(stageStart).Seconds())

	// 释放非 root 包（transitive deps）的 AST + TypesInfo，立刻 GC。对带 414 个云 SDK
	// module 的项目（实测 prometheus VmRSS 17.8 GB → 预估 4-6 GB），这是把峰值压回
	// 单机可承受范围的关键一步。详见 loader.go::FreeNonRootSyntax 注释 + ADR-0004 v1.1.1。
	freedPkgs := FreeNonRootSyntax(pkgs)
	if freedPkgs > 0 {
		slog.Info("freed non-root package syntax",
			"roots", len(pkgs),
			"freed_dep_packages", freedPkgs)
	}

	stageStart = time.Now()
	prog, err := BuildSSA(pkgs, DefaultSSAConfig())
	if err != nil {
		return nil, fmt.Errorf("failed to build SSA: %w", err)
	}
	metrics.AnalysisStageDuration.WithLabelValues("build_ssa").Observe(time.Since(stageStart).Seconds())

	stageStart = time.Now()
	cg, err := BuildCallGraph(prog, algo)
	if err != nil {
		return nil, fmt.Errorf("failed to build call graph: %w", err)
	}
	metrics.AnalysisStageDuration.WithLabelValues("build_callgraph").Observe(time.Since(stageStart).Seconds())

	stageStart = time.Now()
	collector := NewCollector(pkgs, prog, cg, collectorOpts...)
	result := collector.Collect()
	metrics.AnalysisStageDuration.WithLabelValues("collect").Observe(time.Since(stageStart).Seconds())

	stageStart = time.Now()
	// Extract CFG for all functions reachable via SSA.
	cfgs := extractAllCFGs(prog, pkgs, result)
	metrics.AnalysisStageDuration.WithLabelValues("extract_cfg").Observe(time.Since(stageStart).Seconds())

	stageStart = time.Now()
	// Extract data flow (field reads/writes) from SSA instructions.
	dataFlow := extractDataFlow(prog, pkgs)
	metrics.AnalysisStageDuration.WithLabelValues("extract_dataflow").Observe(time.Since(stageStart).Seconds())

	// Extract AST info (end positions, doc comments) for enrichment.
	var fset *token.FileSet
	if len(pkgs) > 0 {
		fset = pkgs[0].Fset
	}
	astInfo := ExtractASTInfo(pkgs, fset)

	stageStart = time.Now()
	irResult, err := ToIR(result, a.version)
	if err != nil {
		return nil, fmt.Errorf("failed to convert to IR: %w", err)
	}
	metrics.AnalysisStageDuration.WithLabelValues("to_ir").Observe(time.Since(stageStart).Seconds())

	stageStart = time.Now()
	// Enrich IR nodes with end_line and doc from AST.
	enrichIRWithAST(irResult, astInfo)

	// Append CFG nodes and edges to IR.
	appendCFGToIR(irResult, cfgs)

	// Append data flow READS/WRITES edges to IR.
	appendDataFlowToIR(irResult, dataFlow)

	// Append Parameter/Result nodes, ACCEPTS/RETURNS/DECLARES edges.
	appendParametersAndTypeRels(irResult, result)

	// Extract and append IMPLEMENTS edges.
	implEdges := extractImplements(pkgs)
	appendImplementsToIR(irResult, implEdges)

	// Extract and append LAUNCHES/DEFERS edges.
	concEdges := extractConcurrency(prog, pkgs)
	appendConcurrencyToIR(irResult, concEdges)

	// Extract and append CAPTURES/SENDS_TO/RECEIVES_FROM/TYPE_ASSERTS/SELECTS edges.
	ssaEdges := extractSSAEdges(prog, pkgs)
	appendSSAEdgesToIR(irResult, ssaEdges)
	metrics.AnalysisStageDuration.WithLabelValues("enrichment").Observe(time.Since(stageStart).Seconds())

	// A7（task 202606220657）：把节点 file 路径相对化到源根，消除沙箱绝对路径泄漏。
	relativizeNodeFilePaths(irResult, rootDir)
	// A7 扩展（task 202606221050）：边 position（CALLS 调用点 file:line:col）同源泄漏，一并相对化。
	relativizeEdgePositions(irResult, rootDir)

	metrics.AnalysisResultSize.WithLabelValues("nodes").Observe(float64(len(irResult.GetNodes())))
	metrics.AnalysisResultSize.WithLabelValues("edges").Observe(float64(len(irResult.GetEdges())))

	return irResult, nil
}

func resolveGoRoot(rootDir string) (string, []string, []string, error) {
	current := rootDir
	for range 4 {
		resolved, patterns, env, descended, err := resolveGoRootOnce(current)
		if err != nil {
			return "", nil, nil, err
		}
		if !descended {
			return resolved, patterns, env, nil
		}
		current = resolved
	}
	return current, nil, nil, nil
}

func resolveGoRootOnce(rootDir string) (string, []string, []string, bool, error) {
	if hasGoMod(rootDir) {
		return rootDir, nil, nil, false, nil
	}

	entries, err := os.ReadDir(rootDir)
	if err != nil {
		return "", nil, nil, false, fmt.Errorf("failed to read directory: %w", err)
	}

	var subdirs []string
	goFiles := 0
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() {
			if strings.HasPrefix(name, ".") {
				continue
			}
			subdirs = append(subdirs, filepath.Join(rootDir, name))
			continue
		}
		if strings.HasSuffix(name, ".go") {
			goFiles++
		}
	}

	// Common ZIP exports wrap the repository in one top-level directory.
	if goFiles == 0 && len(subdirs) == 1 {
		return subdirs[0], nil, nil, true, nil
	}

	// The Go source tree keeps the main module under src/.
	// Use ./... instead of "std"/"cmd" patterns to allow partial loading
	// when some stdlib packages fail (e.g. cgo, assembly-only packages).
	srcDir := filepath.Join(rootDir, "src")
	if hasGoMod(srcDir) {
		// For bare Go source checkouts (without compiled toolchain),
		// symlink the system's pkg/tool so that GOROOT can point to
		// the source tree while still having access to the compiler.
		ensureGoTools(rootDir)
		return srcDir, []string{"./..."}, []string{"GOROOT=" + rootDir}, false, nil
	}

	var firstModule string
	for _, dir := range subdirs {
		if hasGoMod(dir) {
			if firstModule == "" {
				firstModule = dir
			} else {
				break
			}
		}
	}

	if firstModule != "" {
		return firstModule, nil, nil, false, nil
	}

	return rootDir, nil, nil, false, nil
}

// ensureGoTools creates a symlink from rootDir/pkg/tool to the system Go's
// pkg/tool directory. This allows GOROOT to point to a bare source checkout
// while using the system Go compiler/linker for type checking.
func ensureGoTools(rootDir string) {
	toolDir := filepath.Join(rootDir, "pkg", "tool")
	if _, err := os.Stat(toolDir); err == nil {
		return // already exists
	}

	// Find system GOROOT
	systemGoRoot := os.Getenv("GOROOT")
	if systemGoRoot == "" {
		systemGoRoot = "/usr/local/go" // common default
	}
	systemToolDir := filepath.Join(systemGoRoot, "pkg", "tool")
	if _, err := os.Stat(systemToolDir); err != nil {
		return // system tools not found
	}

	pkgDir := filepath.Join(rootDir, "pkg")
	if err := os.MkdirAll(pkgDir, 0o755); err != nil {
		slog.Warn("failed to create Go tool directory", "dir", pkgDir, "error", err)
		return
	}
	if err := os.Symlink(systemToolDir, toolDir); err != nil && !os.IsExist(err) {
		slog.Warn("failed to symlink Go tools", "target", systemToolDir, "link", toolDir, "error", err)
	}
}

func hasGoMod(dir string) bool {
	info, err := os.Stat(filepath.Join(dir, "go.mod"))
	if err != nil {
		return false
	}
	return !info.IsDir()
}

func choosePatterns(patterns []string, fallback string) []string {
	if len(patterns) > 0 {
		return patterns
	}
	return []string{fallback}
}

func init() {
	// Register SSA analyzer as the default Go analyzer.
	analyzer.Register(NewSSAAnalyzer())
}
