package graph

import (
	"sort"
	"strconv"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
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
	for i := range nodes {
		node := nodes[i]
		nodeIDsOrdered = append(nodeIDsOrdered, node.ID)
	}

	layers := []CardsUaLayer{{
		ID:          "neo4j-derived",
		Name:        "Neo4j derived graph",
		Description: "UA KnowledgeGraph read model derived from the Neo4j code graph.",
		NodeIDs:     nodeIDsOrdered,
	}}

	return &CardsUaKnowledgeGraphResponse{
		Version: "1.0.0",
		Kind:    "knowledge",
		Project: cardsUaProjectMeta(project, graph, version),
		Nodes:   nodes,
		Edges:   edges,
		Layers:  layers,
		Tour:    buildCardsUaKnowledgeTour(nodes, edges, layers),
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

func cardsUaKnowledgeEdgeFromGraphEdge(edge GraphEdge) CardsUaKnowledgeEdge {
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

func knowledgeEdgeTypeForGraphEdge(edge GraphEdge) string {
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

func weightForGraphEdge(edge GraphEdge) float64 {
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
			// Skip present-but-empty string values so the lookup falls through to the
			// next key. joern File nodes carry file="" (present, empty) with the real
			// path in name; without this, "first present key" stops at file="" and the
			// directory grouping collapses every joern file into the "(root)" layer.
			if s, isStr := value.(string); isStr && strings.TrimSpace(s) == "" {
				continue
			}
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

const (
	cardsUaKnowledgeTourMaxSteps    = 12
	cardsUaKnowledgeTourBatchSize   = 5
	cardsUaKnowledgeTourConceptSize = 5
)

func buildCardsUaKnowledgeTour(nodes []CardsUaKnowledgeNode, edges []CardsUaKnowledgeEdge, layers []CardsUaLayer) []CardsUaTourStep {
	if len(nodes) == 0 {
		return []CardsUaTourStep{}
	}

	nodeByID := make(map[string]CardsUaKnowledgeNode, len(nodes))
	for i := range nodes {
		node := nodes[i]
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		nodeByID[node.ID] = node
	}

	primaryIDs := make([]string, 0, len(nodes))
	conceptIDs := make([]string, 0, len(nodes))
	for i := range nodes {
		node := nodes[i]
		if isKnowledgeConceptLike(node) {
			conceptIDs = append(conceptIDs, node.ID)
			continue
		}
		primaryIDs = append(primaryIDs, node.ID)
	}
	if len(primaryIDs) == 0 {
		primaryIDs = append(primaryIDs, conceptIDs...)
		conceptIDs = nil
	}

	degreeByNode := knowledgeTourDegree(nodes, edges)
	orderedPrimaryIDs := knowledgeTourTopologicalOrder(primaryIDs, edges, nodeByID, degreeByNode)
	steps := make([]CardsUaTourStep, 0, cardsUaKnowledgeTourMaxSteps)

	if useLayerTourGrouping(layers, len(nodeByID)) {
		steps = append(steps, knowledgeTourLayerSteps(orderedPrimaryIDs, layers, nodeByID)...)
	} else {
		steps = append(steps, knowledgeTourBatchSteps(orderedPrimaryIDs, nodeByID)...)
	}

	if len(conceptIDs) > 0 && len(steps) < cardsUaKnowledgeTourMaxSteps {
		sort.SliceStable(conceptIDs, func(i, j int) bool {
			left := nodeByID[conceptIDs[i]]
			right := nodeByID[conceptIDs[j]]
			if degreeByNode[left.ID] != degreeByNode[right.ID] {
				return degreeByNode[left.ID] > degreeByNode[right.ID]
			}
			return compareKnowledgeNodes(left, right) < 0
		})
		limit := min(len(conceptIDs), cardsUaKnowledgeTourConceptSize)
		selected := append([]string(nil), conceptIDs[:limit]...)
		steps = append(steps, CardsUaTourStep{
			Title:          "Knowledge concepts",
			Description:    "Finish with semantic topics, claims, and source assets that explain how the code graph should be read.",
			NodeIDs:        selected,
			LanguageLesson: "Concept and source nodes are derived read-model assets over Neo4j facts and generated project documents.",
		})
	}

	if len(steps) == 0 {
		selected := append([]string(nil), knowledgeTourTopologicalOrder(knowledgeNodeIDs(nodes), edges, nodeByID, degreeByNode)...)
		if len(selected) > cardsUaKnowledgeTourBatchSize {
			selected = selected[:cardsUaKnowledgeTourBatchSize]
		}
		steps = append(steps, CardsUaTourStep{
			Title:          "Neo4j knowledge overview",
			Description:    "Start from high-signal code graph entities derived from Neo4j.",
			NodeIDs:        selected,
			LanguageLesson: "This view is a read model over the Neo4j code graph, not a second source of truth.",
		})
	}

	if len(steps) > cardsUaKnowledgeTourMaxSteps {
		steps = steps[:cardsUaKnowledgeTourMaxSteps]
	}
	for i := range steps {
		steps[i].Order = i + 1
	}
	return steps
}

func isKnowledgeConceptLike(node CardsUaKnowledgeNode) bool {
	switch node.Type {
	case "topic", "claim", "source":
		return true
	default:
		return false
	}
}

func knowledgeNodeIDs(nodes []CardsUaKnowledgeNode) []string {
	out := make([]string, 0, len(nodes))
	for i := range nodes {
		node := nodes[i]
		if strings.TrimSpace(node.ID) != "" {
			out = append(out, node.ID)
		}
	}
	return out
}

func useLayerTourGrouping(layers []CardsUaLayer, nodeCount int) bool {
	if len(layers) <= 1 {
		return false
	}
	meaningful := 0
	for _, layer := range layers {
		if len(layer.NodeIDs) == 0 {
			continue
		}
		if len(layer.NodeIDs) >= nodeCount {
			continue
		}
		meaningful++
	}
	return meaningful > 1
}

func knowledgeTourTopologicalOrder(
	nodeIDs []string,
	edges []CardsUaKnowledgeEdge,
	nodeByID map[string]CardsUaKnowledgeNode,
	degreeByNode map[string]int,
) []string {
	nodeSet := make(map[string]struct{}, len(nodeIDs))
	inDegree := make(map[string]int, len(nodeIDs))
	adjacency := make(map[string][]string, len(nodeIDs))
	for _, nodeID := range nodeIDs {
		if _, ok := nodeByID[nodeID]; !ok {
			continue
		}
		nodeSet[nodeID] = struct{}{}
		inDegree[nodeID] = 0
		adjacency[nodeID] = []string{}
	}

	for _, edge := range edges {
		source, target := knowledgeTourDirectedEndpoints(edge)
		if _, ok := nodeSet[source]; !ok {
			continue
		}
		if _, ok := nodeSet[target]; !ok {
			continue
		}
		if source == target {
			continue
		}
		adjacency[source] = append(adjacency[source], target)
		inDegree[target]++
	}
	for nodeID := range adjacency {
		sortKnowledgeTourNodeIDs(adjacency[nodeID], nodeByID, degreeByNode)
	}

	queue := make([]string, 0, len(inDegree))
	for nodeID, degree := range inDegree {
		if degree == 0 {
			queue = append(queue, nodeID)
		}
	}
	sortKnowledgeTourNodeIDs(queue, nodeByID, degreeByNode)

	out := make([]string, 0, len(nodeSet))
	seen := map[string]struct{}{}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		if _, exists := seen[current]; exists {
			continue
		}
		seen[current] = struct{}{}
		out = append(out, current)
		for _, next := range adjacency[current] {
			inDegree[next]--
			if inDegree[next] == 0 {
				queue = append(queue, next)
			}
		}
		sortKnowledgeTourNodeIDs(queue, nodeByID, degreeByNode)
	}

	remainder := make([]string, 0, len(nodeSet)-len(seen))
	for nodeID := range nodeSet {
		if _, exists := seen[nodeID]; !exists {
			remainder = append(remainder, nodeID)
		}
	}
	sortKnowledgeTourNodeIDs(remainder, nodeByID, degreeByNode)
	out = append(out, remainder...)
	return out
}

func knowledgeTourDirectedEndpoints(edge CardsUaKnowledgeEdge) (string, string) {
	if edge.Direction == "backward" {
		return edge.Target, edge.Source
	}
	return edge.Source, edge.Target
}

func sortKnowledgeTourNodeIDs(nodeIDs []string, nodeByID map[string]CardsUaKnowledgeNode, degreeByNode map[string]int) {
	sort.SliceStable(nodeIDs, func(i, j int) bool {
		left := nodeByID[nodeIDs[i]]
		right := nodeByID[nodeIDs[j]]
		if knowledgeTourNodePriority(left) != knowledgeTourNodePriority(right) {
			return knowledgeTourNodePriority(left) < knowledgeTourNodePriority(right)
		}
		if degreeByNode[left.ID] != degreeByNode[right.ID] {
			return degreeByNode[left.ID] > degreeByNode[right.ID]
		}
		return compareKnowledgeNodes(left, right) < 0
	})
}

func knowledgeTourNodePriority(node CardsUaKnowledgeNode) int {
	switch node.Type {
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
		return 9
	}
}

func knowledgeTourDegree(nodes []CardsUaKnowledgeNode, edges []CardsUaKnowledgeEdge) map[string]int {
	out := make(map[string]int, len(nodes))
	for i := range nodes {
		node := nodes[i]
		out[node.ID] = 0
	}
	for _, edge := range edges {
		if _, ok := out[edge.Source]; ok {
			out[edge.Source]++
		}
		if _, ok := out[edge.Target]; ok {
			out[edge.Target]++
		}
	}
	return out
}

func knowledgeTourBatchSteps(orderedIDs []string, nodeByID map[string]CardsUaKnowledgeNode) []CardsUaTourStep {
	steps := []CardsUaTourStep{}
	for i := 0; i < len(orderedIDs) && len(steps) < cardsUaKnowledgeTourMaxSteps; i += cardsUaKnowledgeTourBatchSize {
		end := min(i+cardsUaKnowledgeTourBatchSize, len(orderedIDs))
		batch := append([]string(nil), orderedIDs[i:end]...)
		if len(batch) == 0 {
			continue
		}
		steps = append(steps, CardsUaTourStep{
			Title:          knowledgeTourBatchTitle(len(steps)+1, batch, nodeByID),
			Description:    knowledgeTourBatchDescription(batch, nodeByID),
			NodeIDs:        batch,
			LanguageLesson: "Follow the directed relationships from entry articles into code entities, then use connected topics and sources for context.",
		})
	}
	return steps
}

func knowledgeTourLayerSteps(orderedIDs []string, layers []CardsUaLayer, nodeByID map[string]CardsUaKnowledgeNode) []CardsUaTourStep {
	nodeToLayer := map[string]string{}
	layerByID := map[string]CardsUaLayer{}
	for _, layer := range layers {
		layerByID[layer.ID] = layer
		for _, nodeID := range layer.NodeIDs {
			if _, ok := nodeByID[nodeID]; ok {
				nodeToLayer[nodeID] = layer.ID
			}
		}
	}

	layerOrder := []string{}
	layerNodes := map[string][]string{}
	for _, nodeID := range orderedIDs {
		layerID := nodeToLayer[nodeID]
		if layerID == "" {
			continue
		}
		if _, exists := layerNodes[layerID]; !exists {
			layerOrder = append(layerOrder, layerID)
		}
		if len(layerNodes[layerID]) < cardsUaKnowledgeTourBatchSize {
			layerNodes[layerID] = append(layerNodes[layerID], nodeID)
		}
	}

	steps := []CardsUaTourStep{}
	for _, layerID := range layerOrder {
		if len(steps) >= cardsUaKnowledgeTourMaxSteps {
			break
		}
		layer := layerByID[layerID]
		nodeIDs := layerNodes[layerID]
		if len(nodeIDs) == 0 {
			continue
		}
		description := strings.TrimSpace(layer.Description)
		if description == "" {
			description = knowledgeTourBatchDescription(nodeIDs, nodeByID)
		}
		steps = append(steps, CardsUaTourStep{
			Title:          strings.TrimSpace(layer.Name),
			Description:    description,
			NodeIDs:        append([]string(nil), nodeIDs...),
			LanguageLesson: "This step follows the architecture layer grouping supplied by the UA KnowledgeGraph read model.",
		})
	}
	return steps
}

func knowledgeTourBatchTitle(stepNumber int, nodeIDs []string, nodeByID map[string]CardsUaKnowledgeNode) string {
	if len(nodeIDs) == 0 {
		return "Knowledge step " + strconv.Itoa(stepNumber)
	}
	first := nodeByID[nodeIDs[0]]
	switch first.Type {
	case "article":
		return "Start with " + first.Name
	case "entity":
		return "Code entities around " + first.Name
	default:
		return "Knowledge step " + strconv.Itoa(stepNumber)
	}
}

func knowledgeTourBatchDescription(nodeIDs []string, nodeByID map[string]CardsUaKnowledgeNode) string {
	names := make([]string, 0, len(nodeIDs))
	for _, nodeID := range nodeIDs {
		node := nodeByID[nodeID]
		if strings.TrimSpace(node.Name) != "" {
			names = append(names, node.Name)
		}
	}
	if len(names) == 0 {
		return "Explore the next KnowledgeGraph nodes in the derived Neo4j read model."
	}
	return "Explore " + strings.Join(names, ", ") + " as the next connected section of the KnowledgeGraph."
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
