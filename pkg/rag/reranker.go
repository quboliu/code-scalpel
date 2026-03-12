package rag

import (
	"sort"
)

const rrfK = 60 // Standard RRF constant

// RRFFuse performs Reciprocal Rank Fusion on two ranked result lists.
// It combines scores from both lists and applies graph distance boosting.
func RRFFuse(vectorResults, graphResults []RetrievalResult) []RetrievalResult {
	scores := make(map[string]float64)
	resultMap := make(map[string]RetrievalResult)

	// Score from vector results
	for rank, r := range vectorResults {
		scores[r.EntityID] += 1.0 / float64(rrfK+rank+1)
		resultMap[r.EntityID] = r
	}

	// Score from graph results
	for rank, r := range graphResults {
		scores[r.EntityID] += 1.0 / float64(rrfK+rank+1)
		if existing, ok := resultMap[r.EntityID]; ok {
			// Merge: keep vector result but note it also appeared in graph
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
	for id, r := range resultMap {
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
