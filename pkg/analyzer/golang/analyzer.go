package golang

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// SSAAnalyzer analyzes Go code using go/packages + SSA + callgraph.
type SSAAnalyzer struct {
	extensions []string
	pattern    string
	patterns   []string
	env        []string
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

// Analyze performs SSA + callgraph analysis and converts to IR.
func (a *SSAAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	analysisRoot, patterns, env, err := resolveGoRoot(rootDir)
	if err != nil {
		return nil, err
	}

	pkgs, err := LoadPackages(LoadConfig{
		Context: ctx,
		Dir:     analysisRoot,
		Pattern: a.pattern,
		Patterns: choosePatterns(patterns, a.pattern),
		Tests:   a.tests,
		Env:     env,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to load packages: %w", err)
	}

	prog, err := BuildSSA(pkgs, DefaultSSAConfig())
	if err != nil {
		return nil, fmt.Errorf("failed to build SSA: %w", err)
	}

	cg, err := BuildCallGraph(prog, a.algorithm)
	if err != nil {
		return nil, fmt.Errorf("failed to build call graph: %w", err)
	}

	collector := NewCollector(pkgs, prog, cg)
	result := collector.Collect()

	irResult, err := ToIR(result, a.version)
	if err != nil {
		return nil, fmt.Errorf("failed to convert to IR: %w", err)
	}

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
	srcDir := filepath.Join(rootDir, "src")
	if hasGoMod(srcDir) {
		return srcDir, []string{"std", "cmd"}, []string{"GOROOT=" + rootDir}, false, nil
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
