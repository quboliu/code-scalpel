package rag

import (
	"sort"
	"strings"
)

const rrfK = 60 // Standard RRF constant

// RRFFuse performs Reciprocal Rank Fusion on two ranked result lists (legacy, kept for compatibility).
func RRFFuse(vectorResults, graphResults []RetrievalResult) []RetrievalResult {
	return RRFFuse3(vectorResults, nil, graphResults)
}

// RRFFuse3 performs three-way Reciprocal Rank Fusion: vector + keyword + graph.
// Keyword exact matches get a 1.3x boost for identifier precision.
func RRFFuse3(vectorResults, keywordResults, graphResults []RetrievalResult) []RetrievalResult {
	scores := make(map[string]float64)
	resultMap := make(map[string]RetrievalResult)

	// Score from vector results
	for rank := range vectorResults {
		r := vectorResults[rank]
		scores[r.EntityID] += 1.0 / float64(rrfK+rank+1)
		resultMap[r.EntityID] = r
	}

	// Score from keyword results (with exact match boost)
	for rank := range keywordResults {
		r := keywordResults[rank]
		rrfScore := 1.0 / float64(rrfK+rank+1)
		// 关键词精确匹配额外加权 1.3x
		if r.Score > 1.0 || isExactKeywordMatch(r) {
			rrfScore *= 1.3
		}
		scores[r.EntityID] += rrfScore
		if existing, ok := resultMap[r.EntityID]; ok {
			existing.Source = "hybrid"
			resultMap[r.EntityID] = existing
		} else {
			resultMap[r.EntityID] = r
		}
	}

	// Score from graph results
	for rank := range graphResults {
		r := graphResults[rank]
		scores[r.EntityID] += 1.0 / float64(rrfK+rank+1)
		if existing, ok := resultMap[r.EntityID]; ok {
			existing.Source = "hybrid"
			if r.GraphDistance > 0 && existing.GraphDistance == 0 {
				existing.GraphDistance = r.GraphDistance
			}
			if existing.Relations == "" {
				existing.Relations = r.Relations
			}
			resultMap[r.EntityID] = existing
		} else {
			resultMap[r.EntityID] = r
		}
	}

	// Apply graph distance boost
	for id, score := range scores {
		r := resultMap[id]
		boost := graphDistanceBoost(r.GraphDistance)
		scores[id] = score * boost
	}

	// Sort by fused score descending
	fused := make([]RetrievalResult, 0, len(resultMap))
	for id := range resultMap {
		r := resultMap[id]
		r.Score = scores[id]
		if r.Source == "" {
			r.Source = "hybrid"
		}
		fused = append(fused, r)
	}

	sort.Slice(fused, func(i, j int) bool {
		return fused[i].Score > fused[j].Score
	})

	return fused
}

// isExactKeywordMatch checks if a keyword result has high fulltext relevance score,
// indicating the identifier was precisely matched.
func isExactKeywordMatch(r RetrievalResult) bool {
	// Neo4j fulltext scores > 2.0 typically indicate strong exact matches
	return r.Score > 2.0 || strings.EqualFold(r.Source, "keyword")
}

// graphDistanceBoost returns a multiplier based on graph hop distance.
func graphDistanceBoost(distance int) float64 {
	switch {
	case distance <= 0:
		return 1.0 // direct match or N/A
	case distance == 1:
		return 1.5 // 1-hop neighbor boost
	case distance == 2:
		return 1.2 // 2-hop
	default:
		return 1.0 // 3+ hops
	}
}
