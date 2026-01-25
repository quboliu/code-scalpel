package worker

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	"github.com/quboliu/code-scalpel/backend/pkg/ir"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// GoAnalyzer implements the Analyzer interface for Go code.
type GoAnalyzer struct {
	version string
}

// NewGoAnalyzer creates a new GoAnalyzer.
func NewGoAnalyzer(version string) *GoAnalyzer {
	return &GoAnalyzer{version: version}
}

// Analyze performs Go code analysis and returns the IR result.
func (a *GoAnalyzer) Analyze(ctx context.Context, targetDir string) (*irv1.AnalysisResult, error) {
	// 1. Load packages
	pkgs, err := golang.LoadPackages(golang.LoadConfig{
		Dir:     targetDir,
		Pattern: "./...",
		Tests:   false,
	})
	if err != nil {
		return nil, err
	}

	// 2. Build SSA
	prog, err := golang.BuildSSA(pkgs, golang.DefaultSSAConfig())
	if err != nil {
		return nil, err
	}

	// 3. Build call graph
	cg, err := golang.BuildCallGraph(prog, golang.AlgorithmCHA)
	if err != nil {
		return nil, err
	}

	// 4. Collect data
	collector := golang.NewCollector(pkgs, prog, cg)
	goResult := collector.Collect()

	// 5. Convert to IR
	converter := ir.NewGoConverter(a.version)
	return converter.ToIR(goResult)
}
