package graph

import (
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	cardsUaCodeTourMaxSteps   = 8
	cardsUaCodeTourSampleSize = 5
)

// BuildCardsUaCodeGraph derives a UA-shaped CodeGraph read model from the shared
// Neo4j-derived GraphResponse. Package/file/symbol membership is recovered from
// containment edges and node properties (the same derivation the Domain builder
// uses) and surfaced on CodeMeta so the frontend adapter never has to inspect
// raw Neo4j labels.
func BuildCardsUaCodeGraph(project *models.Project, graph *GraphResponse) *CardsUaCodeGraphResponse {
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

	nodesByID := make(map[string]GraphNode, len(graph.Nodes))
	packages := make(map[string]GraphNode)
	files := make(map[string]GraphNode)
	packageForNode := make(map[string]string)
	fileForNode := make(map[string]string)

	for _, node := range graph.Nodes {
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		nodesByID[node.ID] = node
		switch {
		case isCardsUaPackageNode(node):
			packages[node.ID] = node
			packageForNode[node.ID] = node.ID
		case isCardsUaFileNode(node):
			files[node.ID] = node
			fileForNode[node.ID] = node.ID
		}
	}

	// Recover hierarchy from containment edges (package -> file, file -> symbol).
	for _, edge := range graph.Edges {
		if !isCardsUaContainmentRel(edge.Type) {
			continue
		}
		if _, ok := packages[edge.Source]; ok {
			packageForNode[edge.Target] = edge.Source
		}
		if _, ok := files[edge.Source]; ok {
			fileForNode[edge.Target] = edge.Source
		}
	}
	for fileID, fileNode := range files {
		if packageForNode[fileID] == "" {
			packageForNode[fileID] = packageIDForGraphNode(fileNode, packages)
		}
	}
	// Propagate the containing source's package to symbols one hop down.
	for _, edge := range graph.Edges {
		if !isCardsUaContainmentRel(edge.Type) {
			continue
		}
		if sourcePackage := packageForNode[edge.Source]; sourcePackage != "" && packageForNode[edge.Target] == "" {
			packageForNode[edge.Target] = sourcePackage
		}
	}
	// Last resort: derive a symbol's package from its file.
	for nodeID := range nodesByID {
		if packageForNode[nodeID] != "" {
			continue
		}
		if fileID := fileForNode[nodeID]; fileID != "" {
			packageForNode[nodeID] = packageForNode[fileID]
		}
	}

	degree := make(map[string]int, len(nodesByID))
	for _, edge := range graph.Edges {
		if _, ok := nodesByID[edge.Source]; ok {
			degree[edge.Source]++
		}
		if _, ok := nodesByID[edge.Target]; ok {
			degree[edge.Target]++
		}
	}

	outNodes := make([]CardsUaCodeNode, 0, len(nodesByID))
	for _, node := range sortedGraphNodesByID(nodesByID) {
		role := cardsUaCodeRole(node)
		outNodes = append(outNodes, cardsUaCodeNodeFromGraphNode(
			node,
			role,
			packageForNode[node.ID],
			fileForNode[node.ID],
			degree[node.ID],
			project,
		))
	}
	sort.SliceStable(outNodes, func(i, j int) bool {
		return compareCardsUaCodeNodes(outNodes[i], outNodes[j]) < 0
	})

	outEdges := buildCardsUaCodeEdges(graph, nodesByID)
	layers := buildCardsUaCodeLayers(outNodes)

	return &CardsUaCodeGraphResponse{
		Version: "1.0.0",
		Kind:    "code",
		Project: cardsUaProjectMeta(project, graph, version),
		Nodes:   outNodes,
		Edges:   outEdges,
		Layers:  layers,
		Tour:    buildCardsUaCodeTour(outNodes, outEdges),
	}
}

func isCardsUaContainmentRel(relType string) bool {
	switch normalizeRelType(relType) {
	case "contains", "defines", "declares", "has", "member_of", "belongs_to":
		return true
	default:
		return false
	}
}

func cardsUaCodeRole(node GraphNode) string {
	switch {
	case isCardsUaPackageNode(node):
		return "package"
	case isCardsUaFileNode(node):
		return "file"
	default:
		return "symbol"
	}
}

// cardsUaCodeNodeType maps the structural role and original Neo4j type onto the
// UA code display vocabulary. The exact symbol colour in Cards still comes from
// CodeMeta.originalType, so this is display vocabulary only.
func cardsUaCodeNodeType(node GraphNode, role string) string {
	switch role {
	case "package":
		return "module"
	case "file":
		return "file"
	default:
		switch strings.ToLower(strings.TrimSpace(node.Type)) {
		case "class", "struct", "interface", "enum", "trait", "type", "namedtype", "typealias", "record":
			return "class"
		default:
			return "function"
		}
	}
}

func cardsUaCodeNodeFromGraphNode(node GraphNode, role, packageID, fileID string, degree int, project *models.Project) CardsUaCodeNode {
	filePath := firstStringProperty(node.Properties, "file_path", "file", "path")
	lineRange := lineRangeFromProperties(node.Properties)
	name := strings.TrimSpace(node.Name)
	if name == "" {
		name = firstStringProperty(node.Properties, "qualified_name", "id")
	}
	if name == "" {
		name = node.ID
	}
	loc := knowledgeIntFromAny(firstAnyProperty(node.Properties, "loc", "lines", "line_count"))
	qualifiedName := firstStringProperty(node.Properties, "qualified_name", "full_name")

	codeMeta := map[string]any{
		"role":         role,
		"originalType": node.Type,
		"degree":       degree,
		"sourceId":     node.ID,
	}
	if packageID != "" {
		codeMeta["packageId"] = packageID
	}
	if role != "package" && fileID != "" {
		codeMeta["fileId"] = fileID
	}
	if loc > 0 {
		codeMeta["loc"] = loc
	}
	if qualifiedName != "" {
		codeMeta["qualifiedName"] = qualifiedName
	}
	if node.CommunityID != "" {
		codeMeta["communityId"] = node.CommunityID
	}

	return CardsUaCodeNode{
		ID:            node.ID,
		Type:          cardsUaCodeNodeType(node, role),
		Name:          name,
		FilePath:      filePath,
		LineRange:     lineRange,
		Summary:       cardsUaCodeSummary(node, role, filePath),
		Tags:          stableTags([]string{role, strings.ToLower(node.Type), packageID}),
		Complexity:    complexityForGraphNode(node),
		LanguageNotes: cardsUaLanguageNotes(project),
		CodeMeta:      codeMeta,
	}
}

func cardsUaCodeSummary(node GraphNode, role, filePath string) string {
	if value := firstStringProperty(node.Properties, "summary", "description", "doc", "comment"); value != "" {
		return value
	}
	switch role {
	case "package":
		return strings.TrimSpace(node.Name) + " package grouping derived from Neo4j code facts."
	case "file":
		if filePath != "" {
			return "Source file " + filePath + " derived from the Neo4j code graph."
		}
		return strings.TrimSpace(node.Name) + " source file derived from the Neo4j code graph."
	default:
		parts := []string{node.Type}
		if filePath != "" {
			parts = append(parts, "in "+filePath)
		}
		return strings.Join(parts, " ") + " derived from the Neo4j code graph."
	}
}

func buildCardsUaCodeEdges(graph *GraphResponse, nodesByID map[string]GraphNode) []CardsUaCodeEdge {
	edges := make([]CardsUaCodeEdge, 0, len(graph.Edges))
	seen := make(map[string]struct{}, len(graph.Edges))
	for _, edge := range graph.Edges {
		// Hierarchy lives on CodeMeta; only semantic relationships become edges.
		if isCardsUaContainmentRel(edge.Type) {
			continue
		}
		if _, ok := nodesByID[edge.Source]; !ok {
			continue
		}
		if _, ok := nodesByID[edge.Target]; !ok {
			continue
		}
		if edge.Source == edge.Target {
			continue
		}
		edgeType := cardsUaCodeEdgeType(edge.Type)
		key := edgeType + "\x00" + edge.Source + "\x00" + edge.Target
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		description := firstStringProperty(edge.Properties, "description", "summary")
		if description == "" {
			description = strings.TrimSpace(edge.Type)
		}
		edges = append(edges, CardsUaCodeEdge{
			Source:      edge.Source,
			Target:      edge.Target,
			Type:        edgeType,
			Direction:   "forward",
			Description: description,
			Weight:      weightForGraphEdge(edge),
		})
	}
	sort.SliceStable(edges, func(i, j int) bool {
		if edges[i].Type != edges[j].Type {
			return edges[i].Type < edges[j].Type
		}
		if edges[i].Source != edges[j].Source {
			return edges[i].Source < edges[j].Source
		}
		return edges[i].Target < edges[j].Target
	})
	return edges
}

// cardsUaCodeEdgeType maps a Neo4j relationship type onto the UA code edge
// vocabulary. Unknown relationships fall back to "related" so the response never
// carries an out-of-contract edge type (which would invalidate the whole native
// source on the frontend and force a needless GeoJSON fallback).
func cardsUaCodeEdgeType(relType string) string {
	switch normalizeRelType(relType) {
	case "calls", "invokes":
		return "calls"
	case "imports", "import":
		return "imports"
	case "exports", "export":
		return "exports"
	case "implements":
		return "implements"
	case "extends", "inherits", "inherit":
		return "inherits"
	case "references", "uses", "reads", "depends_on", "depends":
		return "depends_on"
	case "writes", "writes_to":
		return "writes_to"
	case "reads_from":
		return "reads_from"
	case "subscribes":
		return "subscribes"
	case "publishes":
		return "publishes"
	case "configures", "configure":
		return "configures"
	case "tested_by", "tests":
		return "tested_by"
	case "routes", "serves":
		return "routes"
	case "similar_to":
		return "similar_to"
	default:
		return "related"
	}
}

func buildCardsUaCodeLayers(nodes []CardsUaCodeNode) []CardsUaLayer {
	order := make([]string, 0)
	members := make(map[string][]string)
	names := make(map[string]string)
	for _, node := range nodes {
		packageID := cardsUaCodePackageID(node)
		if packageID == "" {
			continue
		}
		if _, ok := members[packageID]; !ok {
			order = append(order, packageID)
			names[packageID] = packageID
		}
		members[packageID] = append(members[packageID], node.ID)
		if cardsUaCodeRoleOf(node) == "package" {
			names[packageID] = node.Name
		}
	}
	sort.Strings(order)
	layers := make([]CardsUaLayer, 0, len(order))
	for _, packageID := range order {
		nodeIDs := members[packageID]
		if len(nodeIDs) == 0 {
			continue
		}
		layers = append(layers, CardsUaLayer{
			ID:          "layer:" + packageID,
			Name:        names[packageID],
			Description: fmt.Sprintf("%d nodes grouped under %s", len(nodeIDs), names[packageID]),
			NodeIDs:     nodeIDs,
		})
	}
	return layers
}

func buildCardsUaCodeTour(nodes []CardsUaCodeNode, edges []CardsUaCodeEdge) []CardsUaTourStep {
	if len(nodes) == 0 {
		return []CardsUaTourStep{}
	}
	degree := make(map[string]int, len(nodes))
	for _, edge := range edges {
		degree[edge.Source]++
		degree[edge.Target]++
	}
	byRole := map[string][]CardsUaCodeNode{}
	for _, node := range nodes {
		role := cardsUaCodeRoleOf(node)
		byRole[role] = append(byRole[role], node)
	}
	steps := make([]CardsUaTourStep, 0, cardsUaCodeTourMaxSteps)
	for _, role := range []string{"package", "file", "symbol"} {
		group := byRole[role]
		if len(group) == 0 {
			continue
		}
		sort.SliceStable(group, func(i, j int) bool {
			if degree[group[i].ID] != degree[group[j].ID] {
				return degree[group[i].ID] > degree[group[j].ID]
			}
			return compareCardsUaCodeNodes(group[i], group[j]) < 0
		})
		limit := min(len(group), cardsUaCodeTourSampleSize)
		nodeIDs := make([]string, 0, limit)
		for _, node := range group[:limit] {
			nodeIDs = append(nodeIDs, node.ID)
		}
		steps = append(steps, CardsUaTourStep{
			Title:          strings.Title(role) + " overview",
			Description:    "Review high-signal " + role + " nodes in the CodeGraph.",
			NodeIDs:        nodeIDs,
			LanguageLesson: "CodeGraph is a read model over package, file, symbol, and relationship facts from Neo4j.",
		})
		if len(steps) >= cardsUaCodeTourMaxSteps {
			break
		}
	}
	for i := range steps {
		steps[i].Order = i + 1
	}
	return steps
}

func cardsUaCodePackageID(node CardsUaCodeNode) string {
	if node.CodeMeta == nil {
		return ""
	}
	if value, ok := node.CodeMeta["packageId"].(string); ok {
		return strings.TrimSpace(value)
	}
	return ""
}

func cardsUaCodeRoleOf(node CardsUaCodeNode) string {
	if node.CodeMeta == nil {
		return "symbol"
	}
	if value, ok := node.CodeMeta["role"].(string); ok && value != "" {
		return value
	}
	return "symbol"
}

func compareCardsUaCodeNodes(left, right CardsUaCodeNode) int {
	roleRank := map[string]int{"package": 0, "file": 1, "symbol": 2}
	lr, rr := roleRank[cardsUaCodeRoleOf(left)], roleRank[cardsUaCodeRoleOf(right)]
	if lr != rr {
		return lr - rr
	}
	if cmp := strings.Compare(strings.ToLower(left.Name), strings.ToLower(right.Name)); cmp != 0 {
		return cmp
	}
	return strings.Compare(left.ID, right.ID)
}

func sortedGraphNodesByID(nodes map[string]GraphNode) []GraphNode {
	ids := make([]string, 0, len(nodes))
	for id := range nodes {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := make([]GraphNode, 0, len(ids))
	for _, id := range ids {
		out = append(out, nodes[id])
	}
	return out
}
