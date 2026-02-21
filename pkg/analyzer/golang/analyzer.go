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
	analysisRoot, err := resolveGoRoot(rootDir)
	if err != nil {
		return nil, err
	}

	pkgs, err := LoadPackages(LoadConfig{
		Context: ctx,
		Dir:     analysisRoot,
		Pattern: a.pattern,
		Tests:   a.tests,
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

func resolveGoRoot(rootDir string) (string, error) {
	if hasGoMod(rootDir) {
		return rootDir, nil
	}

	entries, err := os.ReadDir(rootDir)
	if err != nil {
		return "", fmt.Errorf("failed to read directory: %w", err)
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

	if goFiles == 0 && len(subdirs) == 1 && hasGoMod(subdirs[0]) {
		return subdirs[0], nil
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
		return firstModule, nil
	}

	return rootDir, nil
}

func hasGoMod(dir string) bool {
	info, err := os.Stat(filepath.Join(dir, "go.mod"))
	if err != nil {
		return false
	}
	return !info.IsDir()
}

func init() {
	// Register SSA analyzer as the default Go analyzer.
	analyzer.Register(NewSSAAnalyzer())
}
