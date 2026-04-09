package rag

import (
	"fmt"
	"testing"
)

// BenchmarkRRFFuse3 measures three-way reciprocal rank fusion.
func BenchmarkRRFFuse3(b *testing.B) {
	for _, size := range []int{10, 50, 100} {
		b.Run(fmt.Sprintf("size_%d", size), func(b *testing.B) {
			vector := generateResults(size, "vector")
			keyword := generateResults(size, "keyword")
			graph := generateGraphResults(size)
			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				_ = RRFFuse3(vector, keyword, graph)
			}
		})
	}
}

// BenchmarkRRFFuse measures legacy two-way fusion.
func BenchmarkRRFFuse(b *testing.B) {
	vector := generateResults(50, "vector")
	graph := generateGraphResults(50)
	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_ = RRFFuse(vector, graph)
	}
}

// BenchmarkGraphDistanceBoost measures the distance boost lookup.
func BenchmarkGraphDistanceBoost(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = graphDistanceBoost(1)
		_ = graphDistanceBoost(2)
		_ = graphDistanceBoost(3)
		_ = graphDistanceBoost(0)
	}
}

func generateResults(n int, source string) []RetrievalResult {
	results := make([]RetrievalResult, n)
	for i := range n {
		results[i] = RetrievalResult{
			EntityID:      fmt.Sprintf("entity_%s_%d", source, i),
			Name:          fmt.Sprintf("Func%s%d", source, i),
			QualifiedName: fmt.Sprintf("pkg.Func%s%d", source, i),
			EntityType:    "Function",
			Score:         1.0 - float64(i)*0.01,
			Source:        source,
		}
	}
	return results
}

func generateGraphResults(n int) []RetrievalResult {
	results := make([]RetrievalResult, n)
	for i := range n {
		results[i] = RetrievalResult{
			EntityID:      fmt.Sprintf("entity_graph_%d", i),
			Name:          fmt.Sprintf("FuncGraph%d", i),
			QualifiedName: fmt.Sprintf("pkg.FuncGraph%d", i),
			EntityType:    "Function",
			Score:         0.5 - float64(i)*0.005,
			Source:        "graph",
			GraphDistance:  (i % 3) + 1,
		}
	}
	return results
}
