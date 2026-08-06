package graph

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	lexiconpkg "github.com/quboliu/code-scalpel/backend/pkg/lexicon"
)

const maxInsightClaimsPerKind = 8

type CardsUaSemanticAssets struct {
	Nodes []CardsUaKnowledgeNode
	Edges []CardsUaKnowledgeEdge
}

func (a CardsUaSemanticAssets) Empty() bool {
	return len(a.Nodes) == 0 && len(a.Edges) == 0
}

func BuildCardsUaSemanticAssets(terms []models.LexiconTerm, insights *GraphInsightsResponse, documents []CardsUaDocumentAsset, base *CardsUaKnowledgeGraphResponse) CardsUaSemanticAssets {
	index := newCardsUaKnowledgeIndex(base)
	nodes := make([]CardsUaKnowledgeNode, 0, len(terms)+len(documents)+32)
	edges := make([]CardsUaKnowledgeEdge, 0, len(terms)+len(documents)+64)

	for i := range terms {
		term := terms[i]
		node := lexiconTermKnowledgeNode(term)
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		nodes = append(nodes, node)
		for _, targetID := range lexiconTermTargets(term, index) {
			edges = append(edges, CardsUaKnowledgeEdge{
				Source:      node.ID,
				Target:      targetID,
				Type:        "mentions",
				Direction:   "forward",
				Description: "Lexicon evidence",
				Weight:      0.6,
			})
		}
	}

	claimNodes, claimEdges := insightClaimAssets(insights, index)
	nodes = append(nodes, claimNodes...)
	edges = append(edges, claimEdges...)

	documentNodes, documentEdges := documentKnowledgeAssets(documents, index, insightSourceID(insights))
	nodes = append(nodes, documentNodes...)
	edges = append(edges, documentEdges...)

	sort.SliceStable(nodes, func(i, j int) bool {
		return compareKnowledgeNodes(nodes[i], nodes[j]) < 0
	})
	sort.SliceStable(edges, func(i, j int) bool {
		return compareKnowledgeEdges(edges[i], edges[j]) < 0
	})
	return CardsUaSemanticAssets{Nodes: nodes, Edges: edges}
}

func MergeCardsUaSemanticAssets(base *CardsUaKnowledgeGraphResponse, assets CardsUaSemanticAssets) *CardsUaKnowledgeGraphResponse {
	if base == nil {
		base = &CardsUaKnowledgeGraphResponse{
			Version: "1.0.0",
			Kind:    "knowledge",
			Project: CardsUaProjectMeta{
				Name:        "Code graph",
				Languages:   []string{},
				Frameworks:  []string{},
				Description: "UA KnowledgeGraph read model derived from Neo4j.",
			},
			Nodes:  []CardsUaKnowledgeNode{},
			Edges:  []CardsUaKnowledgeEdge{},
			Layers: []CardsUaLayer{},
			Tour:   []CardsUaTourStep{},
		}
	}

	out := *base
	out.Nodes = append([]CardsUaKnowledgeNode(nil), base.Nodes...)
	out.Edges = append([]CardsUaKnowledgeEdge(nil), base.Edges...)
	out.Layers = append([]CardsUaLayer(nil), base.Layers...)
	out.Tour = append([]CardsUaTourStep(nil), base.Tour...)

	nodeIDs := make(map[string]struct{}, len(out.Nodes)+len(assets.Nodes))
	for i := range out.Nodes {
		node := out.Nodes[i]
		if strings.TrimSpace(node.ID) != "" {
			nodeIDs[node.ID] = struct{}{}
		}
	}
	for i := range assets.Nodes {
		node := assets.Nodes[i]
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		if _, exists := nodeIDs[node.ID]; exists {
			continue
		}
		nodeIDs[node.ID] = struct{}{}
		out.Nodes = append(out.Nodes, node)
	}

	edgeIDs := make(map[string]struct{}, len(out.Edges)+len(assets.Edges))
	for _, edge := range out.Edges {
		edgeIDs[knowledgeEdgeKey(edge)] = struct{}{}
	}
	for _, edge := range assets.Edges {
		if strings.TrimSpace(edge.Source) == "" || strings.TrimSpace(edge.Target) == "" || edge.Source == edge.Target {
			continue
		}
		if _, ok := nodeIDs[edge.Source]; !ok {
			continue
		}
		if _, ok := nodeIDs[edge.Target]; !ok {
			continue
		}
		key := knowledgeEdgeKey(edge)
		if _, exists := edgeIDs[key]; exists {
			continue
		}
		edgeIDs[key] = struct{}{}
		out.Edges = append(out.Edges, edge)
	}

	sort.SliceStable(out.Nodes, func(i, j int) bool {
		return compareKnowledgeNodes(out.Nodes[i], out.Nodes[j]) < 0
	})
	sort.SliceStable(out.Edges, func(i, j int) bool {
		return compareKnowledgeEdges(out.Edges[i], out.Edges[j]) < 0
	})
	if len(out.Layers) > 0 {
		out.Layers[0].NodeIDs = make([]string, 0, len(out.Nodes))
		for i := range out.Nodes {
			node := out.Nodes[i]
			out.Layers[0].NodeIDs = append(out.Layers[0].NodeIDs, node.ID)
		}
	}
	out.Tour = buildCardsUaKnowledgeTour(out.Nodes, out.Edges, out.Layers)
	return &out
}

type cardsUaKnowledgeIndex struct {
	nodeIDs      map[string]struct{}
	fileToNodeID map[string]string
}

func newCardsUaKnowledgeIndex(graph *CardsUaKnowledgeGraphResponse) cardsUaKnowledgeIndex {
	index := cardsUaKnowledgeIndex{
		nodeIDs:      map[string]struct{}{},
		fileToNodeID: map[string]string{},
	}
	if graph == nil {
		return index
	}
	for i := range graph.Nodes {
		node := graph.Nodes[i]
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		index.nodeIDs[node.ID] = struct{}{}
		if node.FilePath != "" {
			index.fileToNodeID[normalizeSemanticPath(node.FilePath)] = node.ID
		}
		if strings.HasPrefix(node.ID, "file:") {
			index.fileToNodeID[normalizeSemanticPath(strings.TrimPrefix(node.ID, "file:"))] = node.ID
		}
	}
	return index
}

func (i cardsUaKnowledgeIndex) hasNode(id string) bool {
	_, ok := i.nodeIDs[id]
	return ok
}

func (i cardsUaKnowledgeIndex) nodeIDForFile(filePath string) string {
	normalized := normalizeSemanticPath(filePath)
	if normalized == "" {
		return ""
	}
	if id := i.fileToNodeID[normalized]; id != "" {
		return id
	}
	for candidatePath, id := range i.fileToNodeID {
		if strings.HasSuffix(candidatePath, normalized) || strings.HasSuffix(normalized, candidatePath) {
			return id
		}
	}
	return ""
}

func lexiconTermKnowledgeNode(term models.LexiconTerm) CardsUaKnowledgeNode {
	entryKind := strings.TrimSpace(term.EntryKind)
	if entryKind == "" {
		entryKind = models.LexiconEntryKindConcept
	}
	nodeType := "topic"
	if entryKind == models.LexiconEntryKindSymbol {
		nodeType = "entity"
	}
	content := strings.TrimSpace(term.Definition)
	if content == "" {
		content = strings.TrimSpace(term.Usage)
	}
	if content == "" {
		content = strings.TrimSpace(term.Term)
	}
	aliases := parseLexiconAliases(term.Aliases)
	evidence := parseLexiconEvidence(term.Evidence)

	meta := map[string]any{
		"category":  strings.TrimSpace(term.Category),
		"content":   content,
		"entryKind": entryKind,
		"scope":     strings.TrimSpace(term.Scope),
		"scopeRef":  strings.TrimSpace(term.ScopeRef),
	}
	if term.Domain != "" {
		meta["domain"] = term.Domain
	}
	if len(aliases) > 0 {
		meta["aliases"] = aliases
	}
	if len(evidence) > 0 {
		meta["evidence"] = evidence
	}

	return CardsUaKnowledgeNode{
		ID:            fmt.Sprintf("lexicon:%s:%s", entryKind, term.ID.String()),
		Type:          nodeType,
		Name:          strings.TrimSpace(term.Term),
		Summary:       content,
		Tags:          stableTags([]string{"lexicon", entryKind, term.Scope, term.Category, term.Domain}),
		Complexity:    "simple",
		LanguageNotes: "",
		KnowledgeMeta: meta,
	}
}

func lexiconTermTargets(term models.LexiconTerm, index cardsUaKnowledgeIndex) []string {
	targets := make([]string, 0, 4)
	seen := map[string]struct{}{}
	add := func(id string) {
		id = strings.TrimSpace(id)
		if id == "" {
			return
		}
		if !index.hasNode(id) {
			return
		}
		if _, ok := seen[id]; ok {
			return
		}
		seen[id] = struct{}{}
		targets = append(targets, id)
	}

	add(term.ScopeRef)
	for _, ev := range parseLexiconEvidence(term.Evidence) {
		add(ev.NodeID)
		if id := index.nodeIDForFile(ev.File); id != "" {
			add(id)
		}
	}
	sort.Strings(targets)
	return targets
}

func parseLexiconAliases(raw string) []string {
	var aliases []string
	if err := json.Unmarshal([]byte(strings.TrimSpace(raw)), &aliases); err != nil {
		return nil
	}
	return stableTags(aliases)
}

func parseLexiconEvidence(raw string) []lexiconpkg.Evidence {
	var evidence []lexiconpkg.Evidence
	if err := json.Unmarshal([]byte(strings.TrimSpace(raw)), &evidence); err != nil {
		return nil
	}
	return evidence
}

func insightClaimAssets(insights *GraphInsightsResponse, index cardsUaKnowledgeIndex) ([]CardsUaKnowledgeNode, []CardsUaKnowledgeEdge) {
	if insights == nil {
		return nil, nil
	}
	nodes := make([]CardsUaKnowledgeNode, 0, 32)
	edges := make([]CardsUaKnowledgeEdge, 0, 64)
	source, hasSource := insightSourceNode(insights.Summary)
	if hasSource {
		nodes = append(nodes, source)
	}
	appendClaim := func(kind, title, content string, score int, targets ...string) {
		title = strings.TrimSpace(title)
		content = strings.TrimSpace(content)
		if title == "" || content == "" {
			return
		}
		node := CardsUaKnowledgeNode{
			ID:         "claim:insight:" + kind + ":" + shortSemanticHash(title, content),
			Type:       "claim",
			Name:       title,
			Summary:    content,
			Tags:       stableTags([]string{"insight", kind}),
			Complexity: "simple",
			KnowledgeMeta: map[string]any{
				"category": "Graph Insight",
				"content":  content,
				"kind":     kind,
				"score":    score,
			},
		}
		nodes = append(nodes, node)
		if hasSource {
			edges = append(edges, CardsUaKnowledgeEdge{
				Source:      node.ID,
				Target:      source.ID,
				Type:        "cites",
				Direction:   "forward",
				Description: "Graph insight source",
				Weight:      1,
			})
		}
		seenTargets := map[string]struct{}{}
		for _, target := range targets {
			target = strings.TrimSpace(target)
			if target == "" {
				continue
			}
			if !index.hasNode(target) {
				if fileTarget := index.nodeIDForFile(target); fileTarget != "" {
					target = fileTarget
				}
			}
			if !index.hasNode(target) {
				continue
			}
			if _, ok := seenTargets[target]; ok {
				continue
			}
			seenTargets[target] = struct{}{}
			edges = append(edges, CardsUaKnowledgeEdge{
				Source:      node.ID,
				Target:      target,
				Type:        "mentions",
				Direction:   "forward",
				Description: "Graph insight evidence",
				Weight:      0.8,
			})
		}
	}

	appendHotspotClaims("hot_package", "Hot package", insights.HotPackages, appendClaim)
	appendHotspotClaims("hot_file", "Hot file", insights.HotFiles, appendClaim)
	appendHotspotClaims("hot_function", "Hot function", insights.HotFunctions, appendClaim)
	appendHotspotClaims("entry_function", "Entry function", insights.EntryFunctions, appendClaim)
	appendCallPairClaims(insights.CrossPackageCalls, appendClaim)
	appendCycleClaims(insights.CyclicPackages, appendClaim)
	return nodes, edges
}

func insightSourceNode(summary GraphInsightsSummary) (CardsUaKnowledgeNode, bool) {
	if summary.Packages == 0 && summary.Functions == 0 && summary.Methods == 0 && summary.Calls == 0 && summary.References == 0 {
		return CardsUaKnowledgeNode{}, false
	}
	content := fmt.Sprintf("Project graph contains %d packages, %d functions, %d methods, %d calls, and %d references.", summary.Packages, summary.Functions, summary.Methods, summary.Calls, summary.References)
	return CardsUaKnowledgeNode{
		ID:         "source:graph-insights:" + shortSemanticHash(content),
		Type:       "source",
		Name:       "Graph Insights Snapshot",
		Summary:    content,
		Tags:       stableTags([]string{"graph-insights", "insight", "source"}),
		Complexity: "simple",
		KnowledgeMeta: map[string]any{
			"category":   "Graph Insight",
			"content":    content,
			"assetKind":  "graph_insights_snapshot",
			"packages":   summary.Packages,
			"functions":  summary.Functions,
			"methods":    summary.Methods,
			"calls":      summary.Calls,
			"references": summary.References,
		},
	}, true
}

func insightSourceID(insights *GraphInsightsResponse) string {
	if insights == nil {
		return ""
	}
	node, ok := insightSourceNode(insights.Summary)
	if !ok {
		return ""
	}
	return node.ID
}

func appendHotspotClaims(kind, prefix string, items []GraphHotspotItem, appendClaim func(kind, title, content string, score int, targets ...string)) {
	for i, item := range items {
		if i >= maxInsightClaimsPerKind {
			return
		}
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = strings.TrimSpace(item.QualifiedName)
		}
		if name == "" {
			name = strings.TrimSpace(item.File)
		}
		content := fmt.Sprintf("%s %s has score %d with %d entities, %d incoming calls, %d outgoing calls, and %d references.", prefix, name, item.Score, item.EntityCount, item.IncomingCalls, item.OutgoingCalls, item.References)
		appendClaim(kind, prefix+": "+name, content, item.Score, item.ID, item.File)
	}
}

func appendCallPairClaims(items []GraphCallPairItem, appendClaim func(kind, title, content string, score int, targets ...string)) {
	for i, item := range items {
		if i >= maxInsightClaimsPerKind {
			return
		}
		title := "Cross-package calls: " + item.Source + " -> " + item.Target
		content := fmt.Sprintf("%s calls %s %d times across package boundaries.", item.Source, item.Target, item.Calls)
		appendClaim("cross_package_call", title, content, item.Score, item.Source, item.Target)
	}
}

func appendCycleClaims(items []GraphCycleItem, appendClaim func(kind, title, content string, score int, targets ...string)) {
	for i, item := range items {
		if i >= maxInsightClaimsPerKind {
			return
		}
		title := "Cyclic package dependency: " + item.Left + " <-> " + item.Right
		content := fmt.Sprintf("%s and %s call each other (%d vs %d calls), indicating a cyclic package dependency.", item.Left, item.Right, item.CallsLeft, item.CallsRight)
		appendClaim("cyclic_package", title, content, item.Score, item.Left, item.Right)
	}
}

func knowledgeEdgeKey(edge CardsUaKnowledgeEdge) string {
	return edge.Source + "\x00" + edge.Target + "\x00" + edge.Type + "\x00" + edge.Direction
}

func normalizeSemanticPath(value string) string {
	value = strings.TrimSpace(strings.ReplaceAll(value, "\\", "/"))
	value = strings.TrimPrefix(value, "./")
	if idx := strings.Index(value, "/source/"); idx >= 0 {
		value = value[idx+len("/source/"):]
	}
	return value
}

func shortSemanticHash(parts ...string) string {
	h := sha1.New()
	for _, part := range parts {
		_, _ = h.Write([]byte(part))
		_, _ = h.Write([]byte{0})
	}
	return hex.EncodeToString(h.Sum(nil))[:12]
}
