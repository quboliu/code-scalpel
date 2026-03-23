package rag

import (
	"testing"
)

func TestRRFFuse_BothEmpty(t *testing.T) {
	result := RRFFuse(nil, nil)
	if len(result) != 0 {
		t.Errorf("expected empty, got %d results", len(result))
	}
}

func TestRRFFuse_VectorOnly(t *testing.T) {
	vector := []RetrievalResult{
		{EntityID: "a", Name: "FuncA", Score: 0.9, Source: "vector"},
		{EntityID: "b", Name: "FuncB", Score: 0.8, Source: "vector"},
	}
	result := RRFFuse(vector, nil)
	if len(result) != 2 {
		t.Fatalf("expected 2 results, got %d", len(result))
	}
	// First should have higher RRF score
	if result[0].Score <= result[1].Score {
		t.Errorf("expected result[0].Score > result[1].Score, got %f <= %f", result[0].Score, result[1].Score)
	}
}

func TestRRFFuse_GraphOnly(t *testing.T) {
	graph := []RetrievalResult{
		{EntityID: "x", Name: "FuncX", Score: 0.5, Source: "graph", GraphDistance: 1},
		{EntityID: "y", Name: "FuncY", Score: 0.3, Source: "graph", GraphDistance: 2},
	}
	result := RRFFuse(nil, graph)
	if len(result) != 2 {
		t.Fatalf("expected 2 results, got %d", len(result))
	}
	// 1-hop neighbor gets 1.5x boost, so should rank higher
	if result[0].EntityID != "x" {
		t.Errorf("expected 'x' first (1-hop boost), got %s", result[0].EntityID)
	}
}

func TestRRFFuse_HybridMerge(t *testing.T) {
	vector := []RetrievalResult{
		{EntityID: "a", Name: "FuncA", Score: 0.9, Source: "vector"},
		{EntityID: "b", Name: "FuncB", Score: 0.7, Source: "vector"},
	}
	graph := []RetrievalResult{
		{EntityID: "a", Name: "FuncA", Score: 0.5, Source: "graph", GraphDistance: 1},
		{EntityID: "c", Name: "FuncC", Score: 0.3, Source: "graph", GraphDistance: 2},
	}

	result := RRFFuse(vector, graph)
	if len(result) != 3 {
		t.Fatalf("expected 3 results (a, b, c), got %d", len(result))
	}

	// 'a' appears in both lists and should have the highest score
	if result[0].EntityID != "a" {
		t.Errorf("expected 'a' first (in both lists), got %s", result[0].EntityID)
	}
	if result[0].Source != "hybrid" {
		t.Errorf("expected source 'hybrid' for merged result, got %s", result[0].Source)
	}
}

func TestRRFFuse3_ThreeWay(t *testing.T) {
	vector := []RetrievalResult{
		{EntityID: "a", Name: "FuncA", Score: 0.9, Source: "vector"},
		{EntityID: "b", Name: "FuncB", Score: 0.7, Source: "vector"},
	}
	keyword := []RetrievalResult{
		{EntityID: "a", Name: "FuncA", Score: 3.0, Source: "keyword"},
		{EntityID: "d", Name: "FuncD", Score: 2.5, Source: "keyword"},
	}
	graph := []RetrievalResult{
		{EntityID: "c", Name: "FuncC", Score: 0.3, Source: "graph", GraphDistance: 1},
	}

	result := RRFFuse3(vector, keyword, graph)
	if len(result) != 4 {
		t.Fatalf("expected 4 results (a, b, c, d), got %d", len(result))
	}

	// 'a' appears in vector + keyword (with boost), should rank first
	if result[0].EntityID != "a" {
		t.Errorf("expected 'a' first (in vector + keyword), got %s", result[0].EntityID)
	}
	if result[0].Source != "hybrid" {
		t.Errorf("expected source 'hybrid' for merged result, got %s", result[0].Source)
	}
}

func TestRRFFuse3_KeywordOnly(t *testing.T) {
	keyword := []RetrievalResult{
		{EntityID: "x", Name: "GetUser", Score: 5.0, Source: "keyword"},
		{EntityID: "y", Name: "SetUser", Score: 3.0, Source: "keyword"},
	}
	result := RRFFuse3(nil, keyword, nil)
	if len(result) != 2 {
		t.Fatalf("expected 2 results, got %d", len(result))
	}
	if result[0].Score <= result[1].Score {
		t.Errorf("expected result[0].Score > result[1].Score")
	}
}

func TestGraphDistanceBoost(t *testing.T) {
	tests := []struct {
		distance int
		expected float64
	}{
		{0, 1.0},
		{1, 1.5},
		{2, 1.2},
		{3, 1.0},
		{10, 1.0},
	}
	for _, tc := range tests {
		got := graphDistanceBoost(tc.distance)
		if got != tc.expected {
			t.Errorf("graphDistanceBoost(%d) = %f, want %f", tc.distance, got, tc.expected)
		}
	}
}
