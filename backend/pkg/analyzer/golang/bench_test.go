package golang

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/tools/go/packages"
)

// benchProjectRoot returns the project root (contains go.mod).
// Benchmarks analyze the project itself (same as integration tests).
func benchProjectRoot(b *testing.B) string {
	b.Helper()
	wd, err := os.Getwd()
	if err != nil {
		b.Fatal(err)
	}
	root := filepath.Join(wd, "..", "..", "..")
	if _, err := os.Stat(filepath.Join(root, "go.mod")); err != nil {
		b.Skipf("cannot find project root from %s", wd)
	}
	return root
}

// benchPkgs caches loaded packages for benchmarks that need pre-loaded data.
var (
	benchLoadOnce bool
	benchPkgs     []*packages.Package
)

// benchPattern uses a small scope (pkg/rag) for fast iteration.
const benchPattern = "./pkg/rag/..."

func ensureBenchPkgs(b *testing.B) []*packages.Package {
	b.Helper()
	if benchLoadOnce {
		return benchPkgs
	}
	root := benchProjectRoot(b)
	pkgs, err := LoadPackages(LoadConfig{
		Context:  context.Background(),
		Dir:      root,
		Patterns: []string{benchPattern},
	})
	if err != nil {
		b.Fatalf("LoadPackages: %v", err)
	}
	benchPkgs = pkgs
	benchLoadOnce = true
	return pkgs
}

// BenchmarkLoadPackages measures disk I/O for loading Go packages.
func BenchmarkLoadPackages(b *testing.B) {
	root := benchProjectRoot(b)
	ctx := context.Background()
	b.ReportAllocs()
	for b.Loop() {
		_, err := LoadPackages(LoadConfig{
			Context:  ctx,
			Dir:      root,
			Patterns: []string{benchPattern},
		})
		if err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkBuildSSA measures SSA construction from loaded packages.
func BenchmarkBuildSSA(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	cfg := DefaultSSAConfig()
	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_, err := BuildSSA(pkgs, cfg)
		if err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkBuildCallGraph compares call graph algorithms.
func BenchmarkBuildCallGraph(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	prog, err := BuildSSA(pkgs, DefaultSSAConfig())
	if err != nil {
		b.Fatal(err)
	}

	algos := []CallGraphAlgorithm{AlgorithmCHA, AlgorithmRTA, AlgorithmStatic, AlgorithmVTA}
	for _, algo := range algos {
		b.Run(string(algo), func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				_, _ = BuildCallGraph(prog, algo)
			}
		})
	}
}

// BenchmarkCollect measures the collector pass.
func BenchmarkCollect(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	prog, _ := BuildSSA(pkgs, DefaultSSAConfig())
	cg, _ := BuildCallGraph(prog, AlgorithmCHA)

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		c := NewCollector(pkgs, prog, cg)
		_ = c.Collect()
	}
}

// BenchmarkExtractDataFlow measures data flow extraction from SSA instructions.
func BenchmarkExtractDataFlow(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	prog, _ := BuildSSA(pkgs, DefaultSSAConfig())

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_ = extractDataFlow(prog, pkgs)
	}
}

// BenchmarkExtractCFGs measures CFG extraction + cyclomatic complexity.
func BenchmarkExtractCFGs(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	prog, _ := BuildSSA(pkgs, DefaultSSAConfig())
	cg, _ := BuildCallGraph(prog, AlgorithmCHA)
	c := NewCollector(pkgs, prog, cg)
	result := c.Collect()

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_ = extractAllCFGs(prog, pkgs, result)
	}
}

// BenchmarkToIR measures IR conversion with map deduplication.
func BenchmarkToIR(b *testing.B) {
	pkgs := ensureBenchPkgs(b)
	prog, _ := BuildSSA(pkgs, DefaultSSAConfig())
	cg, _ := BuildCallGraph(prog, AlgorithmCHA)
	c := NewCollector(pkgs, prog, cg)
	result := c.Collect()

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_, err := ToIR(result, "bench")
		if err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkFullAnalysisPipeline measures the complete analysis pipeline end-to-end.
func BenchmarkFullAnalysisPipeline(b *testing.B) {
	root := benchProjectRoot(b)
	analyzer := NewSSAAnalyzer()
	ctx := context.Background()

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_, err := analyzer.Analyze(ctx, root)
		if err != nil {
			b.Fatal(err)
		}
	}
}
