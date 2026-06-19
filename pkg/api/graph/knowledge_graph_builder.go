package graph

import (
	"sort"
	"strconv"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func BuildCardsUaKnowledgeGraph(project *models.Project, graph *GraphResponse) *CardsUaKnowledgeGraphResponse {
	if graph == nil {
		graph = &GraphResponse{}
	}
	version := graph.GraphVersion
	if strings.TrimSpace(version) == "" {
		version = graph.LayoutVersion
	}
	if strings.TrimSpace(version) == "" {
		version = "unknown"
	}

	nodes := make([]CardsUaKnowledgeNode, 0, len(graph.Nodes))
	nodeIDs := make(map[string]struct{}, len(graph.Nodes))
	for _, node := range graph.Nodes {
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		nodeIDs[node.ID] = struct{}{}
		nodes = append(nodes, cardsUaKnowledgeNodeFromGraphNode(node, project))
	}
	sort.SliceStable(nodes, func(i, j int) bool {
		return compareKnowledgeNodes(nodes[i], nodes[j]) < 0
	})

	edges := make([]CardsUaKnowledgeEdge, 0, len(graph.Edges))
	for _, edge := range graph.Edges {
		if _, ok := nodeIDs[edge.Source]; !ok {
			continue
		}
		if _, ok := nodeIDs[edge.Target]; !ok {
			continue
		}
		if edge.Source == edge.Target {
			continue
		}
		edges = append(edges, cardsUaKnowledgeEdgeFromGraphEdge(edge))
	}
	sort.SliceStable(edges, func(i, j int) bool {
		return compareKnowledgeEdges(edges[i], edges[j]) < 0
	})

	nodeIDsOrdered := make([]string, 0, len(nodes))
	for _, node := range nodes {
		nodeIDsOrdered = append(nodeIDsOrdered, node.ID)
	}

	return &CardsUaKnowledgeGraphResponse{
		Version: "1.0.0",
		Kind:    "knowledge",
		Project: cardsUaProjectMeta(project, graph, version),
		Nodes:   nodes,
		Edges:   edges,
		Layers: []CardsUaLayer{{
			ID:          "neo4j-derived",
			Name:        "Neo4j derived graph",
			Description: "UA KnowledgeGraph read model derived from the Neo4j code graph.",
			NodeIDs:     nodeIDsOrdered,
		}},
		Tour: buildCardsUaKnowledgeTour(nodes),
	}
}

func cardsUaProjectMeta(project *models.Project, graph *GraphResponse, version string) CardsUaProjectMeta {
	name := "Code graph"
	description := "UA KnowledgeGraph read model derived from Neo4j."
	languages := []string{}
	if project != nil {
		if strings.TrimSpace(project.Name) != "" {
			name = project.Name
		}
		if strings.TrimSpace(project.Description) != "" {
			description = project.Description
		}
		if strings.TrimSpace(project.Language) != "" {
			languages = append(languages, strings.ToLower(strings.TrimSpace(project.Language)))
		}
	}
	analyzedAt := version
	if graph != nil && strings.TrimSpace(graph.GraphVersion) != "" {
		analyzedAt = graph.GraphVersion
	}
	return CardsUaProjectMeta{
		Name:          name,
		Languages:     languages,
		Frameworks:    []string{},
		Description:   description,
		AnalyzedAt:    analyzedAt,
		GitCommitHash: version,
	}
}

func cardsUaKnowledgeNodeFromGraphNode(node GraphNode, project *models.Project) CardsUaKnowledgeNode {
	filePath := firstStringProperty(node.Properties, "file_path", "file", "path")
	lineRange := lineRangeFromProperties(node.Properties)
	name := strings.TrimSpace(node.Name)
	if name == "" {
		name = firstStringProperty(node.Properties, "qualified_name", "id")
	}
	if name == "" {
		name = node.ID
	}

	knowledgeType := knowledgeNodeTypeForGraphNode(node)
	category := categoryForGraphNode(node)
	content := summaryForGraphNode(node, knowledgeType, filePath)
	tags := stableTags([]string{
		strings.ToLower(node.Type),
		knowledgeType,
		category,
		firstStringProperty(node.Properties, "package", "package_id", "package_path"),
	})

	languageNotes := ""
	if project != nil && strings.TrimSpace(project.Language) != "" {
		languageNotes = "Language: " + strings.TrimSpace(project.Language)
	}

	out := CardsUaKnowledgeNode{
		ID:            node.ID,
		Type:          knowledgeType,
		Name:          name,
		FilePath:      filePath,
		LineRange:     lineRange,
		Summary:       content,
		Tags:          tags,
		Complexity:    complexityForGraphNode(node),
		LanguageNotes: languageNotes,
		KnowledgeMeta: map[string]any{
			"category":  category,
			"content":   content,
			"neo4jType": node.Type,
		},
	}
	if qualifiedName := firstStringProperty(node.Properties, "qualified_name", "full_name"); qualifiedName != "" {
		out.KnowledgeMeta["qualifiedName"] = qualifiedName
	}
	if node.CommunityID != "" {
		out.KnowledgeMeta["communityId"] = node.CommunityID
	}
	if node.LayoutVersion != "" {
		out.KnowledgeMeta["layoutVersion"] = node.LayoutVersion
	}
	return out
}

func cardsUaKnowledgeEdgeFromGraphEdge(edge neo4j.Edge) CardsUaKnowledgeEdge {
	edgeType := knowledgeEdgeTypeForGraphEdge(edge)
	description := firstStringProperty(edge.Properties, "description", "summary")
	if description == "" {
		description = strings.TrimSpace(edge.Type)
	}
	return CardsUaKnowledgeEdge{
		Source:      edge.Source,
		Target:      edge.Target,
		Type:        edgeType,
		Direction:   "forward",
		Description: description,
		Weight:      weightForGraphEdge(edge),
	}
}

func knowledgeNodeTypeForGraphNode(node GraphNode) string {
	switch strings.ToLower(strings.TrimSpace(node.Type)) {
	case "package", "module", "namespace", "directory", "community":
		return "topic"
	case "file", "document":
		return "article"
	default:
		return "entity"
	}
}

func knowledgeEdgeTypeForGraphEdge(edge neo4j.Edge) string {
	switch normalizeRelType(edge.Type) {
	case "contains", "defines", "has", "member_of", "belongs_to":
		return "categorized_under"
	case "calls", "references", "reads", "writes", "uses":
		return "mentions"
	case "imports", "depends_on", "extends":
		return "builds_on"
	case "implements":
		return "exemplifies"
	case "related", "similar_to":
		return "related"
	default:
		return "links_to"
	}
}

func normalizeRelType(value string) string {
	return strings.ToLower(strings.TrimSpace(strings.ReplaceAll(value, "-", "_")))
}

func categoryForGraphNode(node GraphNode) string {
	switch knowledgeNodeTypeForGraphNode(node) {
	case "topic":
		return "Structure"
	case "article":
		return "File"
	default:
		return "Code Entity"
	}
}

func summaryForGraphNode(node GraphNode, knowledgeType, filePath string) string {
	if value := firstStringProperty(node.Properties, "summary", "description", "doc", "comment"); value != "" {
		return value
	}
	parts := []string{node.Type}
	if filePath != "" {
		parts = append(parts, "from "+filePath)
	}
	if knowledgeType == "topic" {
		return strings.Join(parts, " ") + " grouping in the Neo4j code graph."
	}
	return strings.Join(parts, " ") + " derived from the Neo4j code graph."
}

func complexityForGraphNode(node GraphNode) string {
	if value := strings.ToLower(firstStringProperty(node.Properties, "complexity")); value == "simple" || value == "moderate" || value == "complex" {
		return value
	}
	loc := knowledgeIntFromAny(firstAnyProperty(node.Properties, "loc", "lines", "line_count"))
	switch {
	case loc >= 160:
		return "complex"
	case loc >= 50:
		return "moderate"
	default:
		return "simple"
	}
}

func weightForGraphEdge(edge neo4j.Edge) float64 {
	weight := knowledgeFloatFromAny(firstAnyProperty(edge.Properties, "weight", "confidence", "count", "calls"))
	if weight <= 0 {
		switch knowledgeEdgeTypeForGraphEdge(edge) {
		case "categorized_under":
			weight = 1
		case "mentions":
			weight = 0.7
		default:
			weight = 0.5
		}
	}
	if weight > 1 {
		weight = 1
	}
	return weight
}

func lineRangeFromProperties(properties map[string]any) []int {
	start := knowledgeIntFromAny(firstAnyProperty(properties, "start_line", "line_start", "startLine"))
	end := knowledgeIntFromAny(firstAnyProperty(properties, "end_line", "line_end", "endLine"))
	if start <= 0 || end <= 0 {
		return nil
	}
	if end < start {
		end = start
	}
	return []int{start, end}
}

func firstStringProperty(properties map[string]any, keys ...string) string {
	value := firstAnyProperty(properties, keys...)
	if value == nil {
		return ""
	}
	return strings.TrimSpace(stringFromAny(value))
}

func firstAnyProperty(properties map[string]any, keys ...string) any {
	for _, key := range keys {
		if value, ok := properties[key]; ok {
			return value
		}
	}
	return nil
}

func knowledgeIntFromAny(value any) int {
	switch typed := value.(type) {
	case int:
		return typed
	case int64:
		return int(typed)
	case int32:
		return int(typed)
	case float64:
		return int(typed)
	case float32:
		return int(typed)
	case string:
		if out, err := strconv.Atoi(strings.TrimSpace(typed)); err == nil {
			return out
		}
	}
	return 0
}

func knowledgeFloatFromAny(value any) float64 {
	switch typed := value.(type) {
	case float64:
		return typed
	case float32:
		return float64(typed)
	case int:
		return float64(typed)
	case int64:
		return float64(typed)
	case int32:
		return float64(typed)
	case string:
		if out, err := strconv.ParseFloat(strings.TrimSpace(typed), 64); err == nil {
			return out
		}
	}
	return 0
}

func stableTags(values []string) []string {
	seen := map[string]struct{}{}
	out := make([]string, 0, len(values))
	for _, value := range values {
		tag := strings.ToLower(strings.TrimSpace(value))
		if tag == "" {
			continue
		}
		if _, ok := seen[tag]; ok {
			continue
		}
		seen[tag] = struct{}{}
		out = append(out, tag)
	}
	sort.Strings(out)
	return out
}

func buildCardsUaKnowledgeTour(nodes []CardsUaKnowledgeNode) []CardsUaTourStep {
	if len(nodes) == 0 {
		return []CardsUaTourStep{}
	}
	limit := min(len(nodes), 5)
	nodeIDs := make([]string, 0, limit)
	for _, node := range nodes[:limit] {
		nodeIDs = append(nodeIDs, node.ID)
	}
	return []CardsUaTourStep{{
		Order:          1,
		Title:          "Neo4j knowledge overview",
		Description:    "Start from high-signal code graph entities derived from Neo4j.",
		NodeIDs:        nodeIDs,
		LanguageLesson: "This view is a read model over the Neo4j code graph, not a second source of truth.",
	}}
}

func compareKnowledgeNodes(a, b CardsUaKnowledgeNode) int {
	if order := knowledgeNodeOrder(a.Type) - knowledgeNodeOrder(b.Type); order != 0 {
		return order
	}
	if cmp := strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name)); cmp != 0 {
		return cmp
	}
	return strings.Compare(a.ID, b.ID)
}

func compareKnowledgeEdges(a, b CardsUaKnowledgeEdge) int {
	if order := knowledgeEdgeOrder(a.Type) - knowledgeEdgeOrder(b.Type); order != 0 {
		return order
	}
	if cmp := strings.Compare(a.Source, b.Source); cmp != 0 {
		return cmp
	}
	if cmp := strings.Compare(a.Target, b.Target); cmp != 0 {
		return cmp
	}
	return strings.Compare(a.Description, b.Description)
}

func knowledgeNodeOrder(value string) int {
	switch value {
	case "article":
		return 0
	case "entity":
		return 1
	case "topic":
		return 2
	case "claim":
		return 3
	case "source":
		return 4
	default:
		return 99
	}
}

func knowledgeEdgeOrder(value string) int {
	switch value {
	case "cites":
		return 0
	case "contradicts":
		return 1
	case "builds_on":
		return 2
	case "exemplifies":
		return 3
	case "categorized_under":
		return 4
	case "authored_by":
		return 5
	case "related":
		return 6
	case "mentions":
		return 7
	case "links_to":
		return 8
	default:
		return 99
	}
}
