package layout

import (
	"math"
	"sort"
)

type WeightedEdge struct {
	Source string
	Target string
	Weight float64
}

type LouvainOptions struct {
	MaxPasses int
	Epsilon   float64
}

type CommunityDetection struct {
	Assignment map[string]string
}

type weightedGraph struct {
	ids         []string
	index       map[string]int
	adj         []map[int]float64
	degree      []float64
	totalWeight float64
}

func DetectCommunities(nodeIDs []string, edges []WeightedEdge, opts LouvainOptions) CommunityDetection {
	if opts.MaxPasses <= 0 {
		opts.MaxPasses = 8
	}
	if opts.Epsilon <= 0 {
		opts.Epsilon = 1e-9
	}
	g := newWeightedGraph(nodeIDs, edges)
	assignment := make(map[string]string, len(g.ids))
	if len(g.ids) == 0 {
		return CommunityDetection{Assignment: assignment}
	}
	if g.totalWeight == 0 {
		for _, id := range g.ids {
			assignment[id] = id
		}
		return CommunityDetection{Assignment: assignment}
	}

	community := make([]int, len(g.ids))
	tot := make([]float64, len(g.ids))
	for i := range g.ids {
		community[i] = i
		tot[i] = g.degree[i]
	}

	for pass := 0; pass < opts.MaxPasses; pass++ {
		moved := false
		passKeys := communityKeys(g.ids, community)
		for i := range g.ids {
			neighborWeights := map[int]float64{}
			for nb, w := range g.adj[i] {
				neighborWeights[community[nb]] += w
			}
			old := community[i]
			ki := g.degree[i]
			tot[old] -= ki

			candidates := make([]int, 0, len(neighborWeights)+1)
			seen := map[int]bool{old: true}
			candidates = append(candidates, old)
			for c := range neighborWeights {
				if !seen[c] {
					seen[c] = true
					candidates = append(candidates, c)
				}
			}
			sort.Slice(candidates, func(a, b int) bool {
				return communityKey(passKeys, candidates[a], g.ids) < communityKey(passKeys, candidates[b], g.ids)
			})

			best := old
			bestScore := moveScore(neighborWeights[old], ki, tot[old], g.totalWeight)
			for _, candidate := range candidates {
				score := moveScore(neighborWeights[candidate], ki, tot[candidate], g.totalWeight)
				if score > bestScore+opts.Epsilon ||
					(math.Abs(score-bestScore) <= opts.Epsilon &&
						communityKey(passKeys, candidate, g.ids) < communityKey(passKeys, best, g.ids)) {
					best = candidate
					bestScore = score
				}
			}

			tot[best] += ki
			if best != old {
				community[i] = best
				moved = true
			}
		}
		if !moved {
			break
		}
	}

	keys := communityKeys(g.ids, community)
	for i, id := range g.ids {
		assignment[id] = keys[community[i]]
	}
	return CommunityDetection{Assignment: assignment}
}

func newWeightedGraph(nodeIDs []string, edges []WeightedEdge) weightedGraph {
	seen := map[string]bool{}
	ids := make([]string, 0, len(nodeIDs))
	for _, id := range nodeIDs {
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		ids = append(ids, id)
	}
	sort.Strings(ids)
	index := make(map[string]int, len(ids))
	for i, id := range ids {
		index[id] = i
	}
	g := weightedGraph{
		ids:    ids,
		index:  index,
		adj:    make([]map[int]float64, len(ids)),
		degree: make([]float64, len(ids)),
	}
	for i := range g.adj {
		g.adj[i] = map[int]float64{}
	}
	for _, e := range edges {
		a, okA := index[e.Source]
		b, okB := index[e.Target]
		if !okA || !okB || a == b {
			continue
		}
		w := e.Weight
		if w <= 0 {
			w = 1
		}
		g.adj[a][b] += w
		g.adj[b][a] += w
		g.degree[a] += w
		g.degree[b] += w
		g.totalWeight += w
	}
	return g
}

func moveScore(kIn, ki, totCommunity, totalWeight float64) float64 {
	return kIn - ki*totCommunity/(2*totalWeight)
}

func communityKeys(ids []string, community []int) map[int]string {
	keys := map[int]string{}
	for i, c := range community {
		id := ids[i]
		if keys[c] == "" || id < keys[c] {
			keys[c] = id
		}
	}
	return keys
}

func communityKey(keys map[int]string, community int, ids []string) string {
	if key := keys[community]; key != "" {
		return key
	}
	if community >= 0 && community < len(ids) {
		return ids[community]
	}
	return ""
}
