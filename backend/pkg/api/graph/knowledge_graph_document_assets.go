package graph

import (
	"strings"
	"time"
)

const (
	cardsUaDocumentSummaryLimit = 240
	cardsUaDocumentExcerptLimit = 1200
)

type CardsUaDocumentAsset struct {
	ID         string
	Type       string
	Name       string
	Path       string
	Content    string
	AssetKind  string
	Category   string
	SourceKind string
	Locale     string
	RevisionID string
	UpdatedAt  time.Time
}

func documentKnowledgeAssets(documents []CardsUaDocumentAsset, index cardsUaKnowledgeIndex, insightSourceID string) ([]CardsUaKnowledgeNode, []CardsUaKnowledgeEdge) {
	nodes := make([]CardsUaKnowledgeNode, 0, len(documents))
	edges := make([]CardsUaKnowledgeEdge, 0, len(documents))
	seen := map[string]struct{}{}

	for i := range documents {
		doc := documents[i]
		node := documentKnowledgeNode(doc)
		if node.ID == "" {
			continue
		}
		if _, ok := seen[node.ID]; ok {
			continue
		}
		seen[node.ID] = struct{}{}
		nodes = append(nodes, node)

		if doc.AssetKind == "profile_card" && insightSourceID != "" {
			edges = append(edges, CardsUaKnowledgeEdge{
				Source:      node.ID,
				Target:      insightSourceID,
				Type:        "cites",
				Direction:   "forward",
				Description: "Profile card cites graph insight source",
				Weight:      0.9,
			})
		}
		if target := index.nodeIDForFile(doc.Path); target != "" {
			edges = append(edges, CardsUaKnowledgeEdge{
				Source:      node.ID,
				Target:      target,
				Type:        "mentions",
				Direction:   "forward",
				Description: "Space document mentions file",
				Weight:      0.5,
			})
		}
	}

	return nodes, edges
}

func documentKnowledgeNode(doc CardsUaDocumentAsset) CardsUaKnowledgeNode {
	id := strings.TrimSpace(doc.ID)
	if id == "" {
		return CardsUaKnowledgeNode{}
	}
	nodeType := strings.TrimSpace(doc.Type)
	if nodeType == "" {
		nodeType = "article"
	}
	name := strings.TrimSpace(doc.Name)
	if name == "" {
		name = strings.TrimSpace(doc.Path)
	}
	summary := markdownPlainText(doc.Content, cardsUaDocumentSummaryLimit)
	if summary == "" {
		summary = name
	}
	excerpt := markdownPlainText(doc.Content, cardsUaDocumentExcerptLimit)
	category := strings.TrimSpace(doc.Category)
	if category == "" {
		category = "Space Document"
	}
	assetKind := strings.TrimSpace(doc.AssetKind)
	if assetKind == "" {
		assetKind = "space_document"
	}
	meta := map[string]any{
		"category":  category,
		"content":   summary,
		"assetKind": assetKind,
		"path":      strings.TrimSpace(doc.Path),
		"excerpt":   excerpt,
	}
	if doc.SourceKind != "" {
		meta["sourceKind"] = doc.SourceKind
	}
	if doc.Locale != "" {
		meta["locale"] = doc.Locale
	}
	if doc.RevisionID != "" {
		meta["revisionId"] = doc.RevisionID
	}
	if !doc.UpdatedAt.IsZero() {
		meta["updatedAt"] = doc.UpdatedAt.UTC().Format(time.RFC3339)
	}

	return CardsUaKnowledgeNode{
		ID:            id,
		Type:          nodeType,
		Name:          name,
		Summary:       summary,
		Tags:          stableTags([]string{"space", assetKind, doc.SourceKind, doc.Locale}),
		Complexity:    "simple",
		LanguageNotes: "",
		KnowledgeMeta: meta,
	}
}

func markdownPlainText(value string, limit int) string {
	value = strings.TrimSpace(value)
	if value == "" || limit <= 0 {
		return ""
	}
	replacer := strings.NewReplacer(
		"\r\n", "\n",
		"\r", "\n",
		"#", " ",
		"`", " ",
		"*", " ",
		"_", " ",
		">", " ",
		"[", " ",
		"]", " ",
		"(", " ",
		")", " ",
		"|", " ",
	)
	value = replacer.Replace(value)
	lines := strings.Split(value, "\n")
	parts := make([]string, 0, len(lines))
	for _, line := range lines {
		line = strings.TrimSpace(line)
		line = strings.TrimLeft(line, "-+0123456789. ")
		if line == "" {
			continue
		}
		parts = append(parts, line)
	}
	plain := strings.Join(strings.Fields(strings.Join(parts, " ")), " ")
	return truncateRunes(plain, limit)
}

func truncateRunes(value string, limit int) string {
	if limit <= 0 {
		return ""
	}
	runes := []rune(strings.TrimSpace(value))
	if len(runes) <= limit {
		return string(runes)
	}
	return strings.TrimSpace(string(runes[:limit-1])) + "..."
}
