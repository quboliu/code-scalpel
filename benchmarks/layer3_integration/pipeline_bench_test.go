//go:build integration

package integration

import (
	"context"
	"os"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// BenchmarkEndToEndAnalysis benchmarks the full analysis pipeline.
// Requires: sample project at BENCH_PROJECT_DIR (or uses default).
func BenchmarkEndToEndAnalysis(b *testing.B) {
	projectDir := os.Getenv("BENCH_PROJECT_DIR")
	if projectDir == "" {
		projectDir = "../../example/testdata"
	}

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
	projectDir := os.Getenv("BENCH_PROJECT_DIR")
	if projectDir == "" {
		projectDir = "../../example/testdata"
	}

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
