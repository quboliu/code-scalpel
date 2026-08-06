package graph

import (
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	cardsUaDomainTourMaxSteps  = 10
	cardsUaDomainStepNodeLimit = 400
)

type cardsUaDomainAggregate struct {
	id       string
	key      string
	name     string
	packages map[string]struct{}
	files    map[string]struct{}
	symbols  int
}

type cardsUaFlowAggregate struct {
	id          string
	packageID   string
	domainID    string
	name        string
	summary     string
	fileIDs     map[string]struct{}
	symbolCount int
}

type cardsUaStepAggregate struct {
	id          string
	fileID      string
	packageID   string
	domainID    string
	name        string
	filePath    string
	symbolCount int
	loc         int
}

func BuildCardsUaDomainGraph(project *models.Project, graph *GraphResponse) *CardsUaDomainGraphResponse {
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
	fileForNode := make(map[string]string)
	packageForNode := make(map[string]string)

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

	for _, edge := range graph.Edges {
		relType := normalizeRelType(edge.Type)
		if relType != "contains" && relType != "defines" && relType != "declares" {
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
	for _, edge := range graph.Edges {
		relType := normalizeRelType(edge.Type)
		if relType != "contains" && relType != "defines" && relType != "declares" {
			continue
		}
		if sourcePackage := packageForNode[edge.Source]; sourcePackage != "" && packageForNode[edge.Target] == "" {
			packageForNode[edge.Target] = sourcePackage
		}
	}

	domains := map[string]*cardsUaDomainAggregate{}
	flows := map[string]*cardsUaFlowAggregate{}
	for packageID, packageNode := range packages {
		domain := ensureCardsUaDomain(domains, packageNode)
		domain.packages[packageID] = struct{}{}
		flows[packageID] = &cardsUaFlowAggregate{
			id:        "flow:" + packageID,
			packageID: packageID,
			domainID:  domain.id,
			name:      cardsUaPackageDisplayName(packageNode),
			summary:   cardsUaPackageSummary(packageNode),
			fileIDs:   map[string]struct{}{},
		}
	}

	steps := map[string]*cardsUaStepAggregate{}
	fileIDs := sortedGraphNodeIDs(files)
	for _, fileID := range fileIDs {
		if len(steps) >= cardsUaDomainStepNodeLimit {
			break
		}
		fileNode := files[fileID]
		packageID := packageForNode[fileID]
		if packageID == "" {
			continue
		}
		flow := flows[packageID]
		if flow == nil {
			continue
		}
		flow.fileIDs[fileID] = struct{}{}
		if domain := domains[flow.domainID]; domain != nil {
			domain.files[fileID] = struct{}{}
		}
		steps[fileID] = &cardsUaStepAggregate{
			id:        "step:" + fileID,
			fileID:    fileID,
			packageID: packageID,
			domainID:  flow.domainID,
			name:      cardsUaFileDisplayName(fileNode),
			filePath:  firstStringProperty(fileNode.Properties, "file_path", "file", "path"),
			loc:       knowledgeIntFromAny(firstAnyProperty(fileNode.Properties, "loc", "lines", "line_count")),
		}
	}

	for nodeID, node := range nodesByID {
		if isCardsUaPackageNode(node) || isCardsUaFileNode(node) {
			continue
		}
		packageID := packageForNode[nodeID]
		if packageID == "" {
			continue
		}
		if flow := flows[packageID]; flow != nil {
			flow.symbolCount++
			if domain := domains[flow.domainID]; domain != nil {
				domain.symbols++
			}
		}
		if fileID := fileForNode[nodeID]; fileID != "" {
			if step := steps[fileID]; step != nil {
				step.symbolCount++
			}
		}
	}

	outNodes := make([]CardsUaDomainNode, 0, len(domains)+len(flows)+len(steps))
	for _, domain := range sortedDomainAggregates(domains) {
		outNodes = append(outNodes, domainAggregateNode(domain, project))
	}
	for _, flow := range sortedFlowAggregates(flows) {
		outNodes = append(outNodes, flowAggregateNode(flow, project))
	}
	for _, step := range sortedStepAggregates(steps) {
		outNodes = append(outNodes, stepAggregateNode(step, project))
	}

	outEdges := buildCardsUaDomainEdges(graph, domains, flows, steps, packageForNode)
	layers := buildCardsUaDomainLayers(domains, flows, steps)

	return &CardsUaDomainGraphResponse{
		Version: "1.0.0",
		Kind:    "domain",
		Project: cardsUaProjectMeta(project, graph, version),
		Nodes:   outNodes,
		Edges:   outEdges,
		Layers:  layers,
		Tour:    buildCardsUaDomainTour(outNodes, outEdges),
	}
}

func ensureCardsUaDomain(domains map[string]*cardsUaDomainAggregate, packageNode GraphNode) *cardsUaDomainAggregate {
	key := cardsUaDomainKeyForPackage(packageNode)
	id := "domain:" + stableDomainSlug(key)
	if current := domains[id]; current != nil {
		return current
	}
	domain := &cardsUaDomainAggregate{
		id:       id,
		key:      key,
		name:     cardsUaDomainDisplayName(key),
		packages: map[string]struct{}{},
		files:    map[string]struct{}{},
	}
	domains[id] = domain
	return domain
}

func buildCardsUaDomainEdges(
	graph *GraphResponse,
	domains map[string]*cardsUaDomainAggregate,
	flows map[string]*cardsUaFlowAggregate,
	steps map[string]*cardsUaStepAggregate,
	packageForNode map[string]string,
) []CardsUaDomainEdge {
	edges := make([]CardsUaDomainEdge, 0, len(flows)+len(steps)+16)
	nodeIDs := map[string]struct{}{}
	for id := range domains {
		nodeIDs[id] = struct{}{}
	}
	for _, flow := range flows {
		nodeIDs[flow.id] = struct{}{}
		edges = append(edges, CardsUaDomainEdge{
			Source:      flow.domainID,
			Target:      flow.id,
			Type:        "contains_flow",
			Direction:   "forward",
			Description: "Domain contains package flow",
			Weight:      1,
		})
	}
	for _, step := range steps {
		nodeIDs[step.id] = struct{}{}
		if flow := flows[step.packageID]; flow != nil {
			edges = append(edges, CardsUaDomainEdge{
				Source:      flow.id,
				Target:      step.id,
				Type:        "flow_step",
				Direction:   "forward",
				Description: "Package flow contains file step",
				Weight:      0.85,
			})
		}
	}

	crossWeights := map[string]float64{}
	for _, edge := range graph.Edges {
		relType := normalizeRelType(edge.Type)
		if relType != "calls" && relType != "references" && relType != "imports" && relType != "depends_on" {
			continue
		}
		sourceFlow := flows[packageForNode[edge.Source]]
		targetFlow := flows[packageForNode[edge.Target]]
		if sourceFlow == nil || targetFlow == nil || sourceFlow.domainID == targetFlow.domainID {
			continue
		}
		key := sourceFlow.domainID + "\x00" + targetFlow.domainID
		crossWeights[key] += 0.12 + weightForGraphEdge(edge)
	}
	for key, rawWeight := range crossWeights {
		parts := strings.Split(key, "\x00")
		if len(parts) != 2 {
			continue
		}
		weight := rawWeight
		if weight > 1 {
			weight = 1
		}
		edges = append(edges, CardsUaDomainEdge{
			Source:      parts[0],
			Target:      parts[1],
			Type:        "cross_domain",
			Direction:   "forward",
			Description: "Cross-domain code relationship",
			Weight:      weight,
		})
	}

	filtered := make([]CardsUaDomainEdge, 0, len(edges))
	seen := map[string]struct{}{}
	for _, edge := range edges {
		if _, ok := nodeIDs[edge.Source]; !ok {
			continue
		}
		if _, ok := nodeIDs[edge.Target]; !ok {
			continue
		}
		if edge.Source == edge.Target {
			continue
		}
		key := fmt.Sprintf("%s:%s:%s", edge.Type, edge.Source, edge.Target)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		filtered = append(filtered, edge)
	}
	sort.SliceStable(filtered, func(i, j int) bool {
		return compareDomainEdges(filtered[i], filtered[j]) < 0
	})
	return filtered
}

func buildCardsUaDomainLayers(
	domains map[string]*cardsUaDomainAggregate,
	flows map[string]*cardsUaFlowAggregate,
	steps map[string]*cardsUaStepAggregate,
) []CardsUaLayer {
	layers := make([]CardsUaLayer, 0, len(domains))
	for _, domain := range sortedDomainAggregates(domains) {
		nodeIDs := []string{domain.id}
		for _, flow := range sortedFlowAggregates(flows) {
			if flow.domainID == domain.id {
				nodeIDs = append(nodeIDs, flow.id)
			}
		}
		for _, step := range sortedStepAggregates(steps) {
			if step.domainID == domain.id {
				nodeIDs = append(nodeIDs, step.id)
			}
		}
		layers = append(layers, CardsUaLayer{
			ID:          domain.id,
			Name:        domain.name,
			Description: fmt.Sprintf("%d flows, %d files, %d symbols", len(domain.packages), len(domain.files), domain.symbols),
			NodeIDs:     nodeIDs,
		})
	}
	return layers
}

func buildCardsUaDomainTour(nodes []CardsUaDomainNode, edges []CardsUaDomainEdge) []CardsUaTourStep {
	if len(nodes) == 0 {
		return []CardsUaTourStep{}
	}
	degree := map[string]int{}
	for _, edge := range edges {
		degree[edge.Source]++
		degree[edge.Target]++
	}
	byType := map[string][]CardsUaDomainNode{}
	for i := range nodes {
		node := nodes[i]
		byType[node.Type] = append(byType[node.Type], node)
	}
	steps := make([]CardsUaTourStep, 0, cardsUaDomainTourMaxSteps)
	for _, nodeType := range []string{"domain", "flow", "step"} {
		group := byType[nodeType]
		sort.SliceStable(group, func(i, j int) bool {
			if degree[group[i].ID] != degree[group[j].ID] {
				return degree[group[i].ID] > degree[group[j].ID]
			}
			return compareDomainNodes(group[i], group[j]) < 0
		})
		if len(group) == 0 {
			continue
		}
		limit := min(len(group), 5)
		nodeIDs := make([]string, 0, limit)
		for i := range group[:limit] {
			node := group[i]
			nodeIDs = append(nodeIDs, node.ID)
		}
		steps = append(steps, CardsUaTourStep{
			Title:          cardsUaTitle(nodeType) + " overview",
			Description:    "Review high-signal " + nodeType + " nodes in the domain graph.",
			NodeIDs:        nodeIDs,
			LanguageLesson: "DomainGraph is a read model over package, file, and relationship facts from Neo4j.",
		})
		if len(steps) >= cardsUaDomainTourMaxSteps {
			break
		}
	}
	for i := range steps {
		steps[i].Order = i + 1
	}
	return steps
}

func domainAggregateNode(domain *cardsUaDomainAggregate, project *models.Project) CardsUaDomainNode {
	return CardsUaDomainNode{
		ID:         domain.id,
		Type:       "domain",
		Name:       domain.name,
		Summary:    fmt.Sprintf("%s groups %d package flows, %d file steps, and %d symbols.", domain.name, len(domain.packages), len(domain.files), domain.symbols),
		Tags:       stableTags([]string{"domain", domain.key}),
		Complexity: complexityForDomainSize(len(domain.packages), len(domain.files), domain.symbols),
		DomainMeta: map[string]any{
			"entities":                sortedStringKeys(domain.packages),
			"businessRules":           []string{},
			"crossDomainInteractions": []string{},
			"source":                  "neo4j-code-facts",
		},
		LanguageNotes: cardsUaLanguageNotes(project),
	}
}

func flowAggregateNode(flow *cardsUaFlowAggregate, project *models.Project) CardsUaDomainNode {
	return CardsUaDomainNode{
		ID:         flow.id,
		Type:       "flow",
		Name:       flow.name,
		Summary:    flow.summary,
		Tags:       stableTags([]string{"flow", flow.name}),
		Complexity: complexityForDomainSize(1, len(flow.fileIDs), flow.symbolCount),
		DomainMeta: map[string]any{
			"entryPoint":  flow.name,
			"entryType":   "manual",
			"packageId":   flow.packageID,
			"fileCount":   len(flow.fileIDs),
			"symbolCount": flow.symbolCount,
		},
		LanguageNotes: cardsUaLanguageNotes(project),
	}
}

func stepAggregateNode(step *cardsUaStepAggregate, project *models.Project) CardsUaDomainNode {
	return CardsUaDomainNode{
		ID:         step.id,
		Type:       "step",
		Name:       step.name,
		FilePath:   step.filePath,
		Summary:    fmt.Sprintf("%s contributes %d symbols to its package flow.", step.name, step.symbolCount),
		Tags:       stableTags([]string{"step", step.filePath}),
		Complexity: complexityForDomainSize(0, 1, step.symbolCount+step.loc/40),
		DomainMeta: map[string]any{
			"packageId":   step.packageID,
			"fileId":      step.fileID,
			"symbolCount": step.symbolCount,
			"loc":         step.loc,
		},
		LanguageNotes: cardsUaLanguageNotes(project),
	}
}

func isCardsUaPackageNode(node GraphNode) bool {
	switch strings.ToLower(strings.TrimSpace(node.Type)) {
	case "package", "module", "namespace":
		return true
	default:
		return false
	}
}

func isCardsUaFileNode(node GraphNode) bool {
	return strings.EqualFold(strings.TrimSpace(node.Type), "file")
}

func packageIDForGraphNode(node GraphNode, packages map[string]GraphNode) string {
	value := firstStringProperty(node.Properties, "package_id", "package", "package_path")
	if value == "" {
		return ""
	}
	for packageID, packageNode := range packages {
		if packageID == value || cardsUaPackageDisplayName(packageNode) == value || firstStringProperty(packageNode.Properties, "qualified_name") == value {
			return packageID
		}
	}
	return ""
}

func cardsUaDomainKeyForPackage(packageNode GraphNode) string {
	packagePath := cardsUaPackageDisplayName(packageNode)
	parts := cardsUaPathParts(packagePath)
	if len(parts) == 0 {
		return "unknown"
	}
	for i, part := range parts {
		switch part {
		case "cmd", "internal", "pkg", "web", "src", "app":
			if i+1 < len(parts) {
				return part + "/" + parts[i+1]
			}
			return part
		}
	}
	if len(parts) >= 2 && strings.Contains(parts[0], ".") {
		return parts[len(parts)-2]
	}
	return parts[0]
}

func cardsUaPackageDisplayName(node GraphNode) string {
	for _, value := range []string{
		firstStringProperty(node.Properties, "package", "package_path", "qualified_name", "path"),
		strings.TrimSpace(node.Name),
		strings.TrimSpace(node.ID),
	} {
		if value != "" {
			return value
		}
	}
	return "unknown"
}

func cardsUaPackageSummary(node GraphNode) string {
	if summary := firstStringProperty(node.Properties, "summary", "description", "doc"); summary != "" {
		return summary
	}
	return cardsUaPackageDisplayName(node) + " package flow derived from Neo4j code facts."
}

func cardsUaFileDisplayName(node GraphNode) string {
	if name := strings.TrimSpace(node.Name); name != "" {
		return name
	}
	if filePath := firstStringProperty(node.Properties, "file_path", "file", "path"); filePath != "" {
		parts := cardsUaPathParts(filePath)
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return node.ID
}

func cardsUaPathParts(value string) []string {
	value = strings.Trim(strings.ReplaceAll(value, "\\", "/"), "/")
	if value == "" {
		return nil
	}
	raw := strings.Split(value, "/")
	parts := make([]string, 0, len(raw))
	for _, part := range raw {
		part = strings.TrimSpace(part)
		if part != "" {
			parts = append(parts, part)
		}
	}
	return parts
}

func cardsUaDomainDisplayName(key string) string {
	parts := cardsUaPathParts(key)
	if len(parts) == 0 {
		return "Unknown Domain"
	}
	for i, part := range parts {
		parts[i] = cardsUaTitle(strings.ReplaceAll(part, "_", " "))
	}
	return strings.Join(parts, " / ")
}

func stableDomainSlug(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	replacer := strings.NewReplacer("/", "-", "\\", "-", ".", "-", " ", "-", ":", "-", "@", "-")
	value = replacer.Replace(value)
	value = strings.Trim(value, "-")
	if value == "" {
		return "unknown"
	}
	return value
}

func cardsUaLanguageNotes(project *models.Project) string {
	if project == nil || strings.TrimSpace(project.Language) == "" {
		return ""
	}
	return "Language: " + strings.TrimSpace(project.Language)
}

func complexityForDomainSize(packages, files, symbols int) string {
	score := packages*8 + files*2 + symbols
	switch {
	case score >= 80:
		return "complex"
	case score >= 24:
		return "moderate"
	default:
		return "simple"
	}
}

func sortedGraphNodeIDs(nodes map[string]GraphNode) []string {
	ids := make([]string, 0, len(nodes))
	for id := range nodes {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	return ids
}

func sortedStringKeys(values map[string]struct{}) []string {
	out := make([]string, 0, len(values))
	for value := range values {
		out = append(out, value)
	}
	sort.Strings(out)
	return out
}

func sortedDomainAggregates(values map[string]*cardsUaDomainAggregate) []*cardsUaDomainAggregate {
	out := make([]*cardsUaDomainAggregate, 0, len(values))
	for _, value := range values {
		out = append(out, value)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].name != out[j].name {
			return out[i].name < out[j].name
		}
		return out[i].id < out[j].id
	})
	return out
}

func sortedFlowAggregates(values map[string]*cardsUaFlowAggregate) []*cardsUaFlowAggregate {
	out := make([]*cardsUaFlowAggregate, 0, len(values))
	for _, value := range values {
		out = append(out, value)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].domainID != out[j].domainID {
			return out[i].domainID < out[j].domainID
		}
		if out[i].name != out[j].name {
			return out[i].name < out[j].name
		}
		return out[i].id < out[j].id
	})
	return out
}

func sortedStepAggregates(values map[string]*cardsUaStepAggregate) []*cardsUaStepAggregate {
	out := make([]*cardsUaStepAggregate, 0, len(values))
	for _, value := range values {
		out = append(out, value)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].domainID != out[j].domainID {
			return out[i].domainID < out[j].domainID
		}
		if out[i].packageID != out[j].packageID {
			return out[i].packageID < out[j].packageID
		}
		if out[i].filePath != out[j].filePath {
			return out[i].filePath < out[j].filePath
		}
		return out[i].id < out[j].id
	})
	return out
}

func compareDomainNodes(left, right CardsUaDomainNode) int {
	typeRank := map[string]int{"domain": 0, "flow": 1, "step": 2}
	if typeRank[left.Type] != typeRank[right.Type] {
		return typeRank[left.Type] - typeRank[right.Type]
	}
	if left.Name != right.Name {
		if left.Name < right.Name {
			return -1
		}
		return 1
	}
	if left.ID < right.ID {
		return -1
	}
	if left.ID > right.ID {
		return 1
	}
	return 0
}

func compareDomainEdges(left, right CardsUaDomainEdge) int {
	typeRank := map[string]int{"contains_flow": 0, "flow_step": 1, "cross_domain": 2}
	if typeRank[left.Type] != typeRank[right.Type] {
		return typeRank[left.Type] - typeRank[right.Type]
	}
	if left.Source != right.Source {
		if left.Source < right.Source {
			return -1
		}
		return 1
	}
	if left.Target < right.Target {
		return -1
	}
	if left.Target > right.Target {
		return 1
	}
	return 0
}
