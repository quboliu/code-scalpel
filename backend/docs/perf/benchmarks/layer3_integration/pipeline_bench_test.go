//go:build integration

package integration

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// BenchmarkEndToEndAnalysis benchmarks the full analysis pipeline.
// BENCH_PROJECT_DIR can point at a repository-external corpus. Without it, the
// benchmark generates a minimal synthetic project in the benchmark temp dir.
func BenchmarkEndToEndAnalysis(b *testing.B) {
	projectDir := benchmarkProjectDir(b)

	analyzer := golang.NewSSAAnalyzer()
	ctx := context.Background()

	// Warm up
	result, err := analyzer.Analyze(ctx, projectDir)
	if err != nil {
		b.Fatalf("warmup Analyze: %v", err)
	}
	b.Logf("Analysis produced %d nodes, %d edges",
		len(result.GetNodes()), len(result.GetEdges()))

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_, err := analyzer.Analyze(ctx, projectDir)
		if err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkCallGraphAlgorithms compares all call graph algorithms end-to-end.
func BenchmarkCallGraphAlgorithms(b *testing.B) {
	projectDir := benchmarkProjectDir(b)

	for _, algo := range []string{"cha", "rta", "static", "vta"} {
		b.Run(algo, func(b *testing.B) {
			analyzer := golang.NewSSAAnalyzer()
			ctx := context.Background()

			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				// AnalyzeWithOptions uses JSON options
				_, err := analyzer.AnalyzeWithOptions(ctx, projectDir, []byte(`{"algorithm":"`+algo+`"}`))
				if err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func benchmarkProjectDir(b *testing.B) string {
	b.Helper()
	if projectDir := os.Getenv("BENCH_PROJECT_DIR"); projectDir != "" {
		return projectDir
	}
	projectDir := filepath.Join(b.TempDir(), "synthetic-go-project")
	if err := os.MkdirAll(projectDir, 0o755); err != nil {
		b.Fatalf("create synthetic benchmark project: %v", err)
	}
	source := []byte("package synthetic\n\nfunc Add(a, b int) int { return a + b }\n")
	if err := os.WriteFile(filepath.Join(projectDir, "main.go"), source, 0o644); err != nil {
		b.Fatalf("write synthetic benchmark project: %v", err)
	}
	return projectDir
}
