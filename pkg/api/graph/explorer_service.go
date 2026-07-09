package graph

import (
	"context"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

const (
	graphExplorerMaxNeighborIDs       = 50
	graphExplorerDefaultNeighborLimit = 50
	graphExplorerMaxNeighborLimit     = 100
	graphExplorerMaxSubgraphIDs       = 200
	graphExplorerDefaultPathDepth     = 8
	graphExplorerMaxPathDepth         = 10
	graphExplorerDefaultPathLimit     = 20
	graphExplorerMaxPathLimit         = 50
	graphExplorerDefaultSearchLimit   = 20
	graphExplorerMaxSearchLimit       = 50
	graphExplorerDefaultMemberLimit   = 60
	graphExplorerMaxMemberLimit       = 200
)

var (
	graphSchemaLabelLineRE = regexp.MustCompile(`^-\s*(.+?):\s*([0-9]+)`)
	graphSchemaRelLineRE   = regexp.MustCompile(`^-\s*\([^)]*\)-\[([^\]]+)\]->\([^)]*\):\s*([0-9]+)`)
)

// GetGraphSchema returns parsed graph schema metadata for the explorer sidebar.
func (s *Service) GetGraphSchema(ctx context.Context, projectID, userID uuid.UUID) (*GraphSchemaResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.schemaReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	raw, err := s.schemaReader.GraphSchema(ctx, projectID.String())
	if err != nil {
		return nil, err
	}
	resp := parseGraphSchema(raw)
	return &resp, nil
}

// GetGraphStatistics returns graph counts plus derived density metrics.
func (s *Service) GetGraphStatistics(ctx context.Context, projectID, userID uuid.UUID) (*GraphStatisticsResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.insightReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	stats, err := s.insightReader.GraphStatistics(ctx, projectID.String())
	if err != nil {
		return nil, err
	}
	resp := GraphStatisticsResponse{
		TotalNodes:  stats.TotalNodes,
		TotalEdges:  stats.TotalEdges,
		NodesByType: graphTypeCountsFromQuery(stats.NodesByType),
		EdgesByType: graphTypeCountsFromQuery(stats.EdgesByType),
	}
	if stats.TotalNodes > 1 {
		resp.Density = float64(stats.TotalEdges) / float64(stats.TotalNodes*(stats.TotalNodes-1))
		resp.AvgDegree = float64(stats.TotalEdges*2) / float64(stats.TotalNodes)
	}
	return &resp, nil
}

// SearchGraphEntities returns catalog-shaped entity hits for the explorer search box.
func (s *Service) SearchGraphEntities(ctx context.Context, projectID, userID uuid.UUID, keyword, kind string, limit int) (*GraphSearchResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.entitySearchReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	effectiveLimit, _ := clampExplorerInt(limit, graphExplorerDefaultSearchLimit, graphExplorerMaxSearchLimit)
	items, err := s.entitySearchReader.SearchEntities(ctx, projectID.String(), keyword, kind, effectiveLimit)
	if err != nil {
		return nil, err
	}
	respItems := make([]GraphSearchItem, 0, len(items))
	for i := range items {
		item := items[i]
		respItems = append(respItems, GraphSearchItem{
			ElementID:     item.ID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			Type:          item.Kind,
			File:          item.File,
			StartLine:     item.StartLine,
		})
	}
	return &GraphSearchResponse{Items: respItems, Total: len(respItems)}, nil
}

// GetGraphNeighbors expands one hop around a bounded set of source entities.
func (s *Service) GetGraphNeighbors(ctx context.Context, projectID, userID uuid.UUID, ids []string, direction string, types []string, limitPerNode int) (*GraphNeighborsResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	sourceIDs, idsTruncated := clampStringList(cleanStringList(ids), graphExplorerMaxNeighborIDs)
	effectiveLimit, limitTruncated := clampExplorerInt(limitPerNode, graphExplorerDefaultNeighborLimit, graphExplorerMaxNeighborLimit)

	// The explorer API speaks the elementId namespace end to end (catalog/search/
	// subgraph), so expansion goes through the browse seam's elementId sibling —
	// never through SearchReader.Neighbors, whose property-id query serves RAG.
	neighbors, err := s.browseReader.NeighborsByElementID(ctx, projectID.String(), sourceIDs)
	if err != nil {
		return nil, err
	}
	graphIDs := graphExplorerNeighborSubgraphIDs(sourceIDs, neighbors)
	graphData, err := s.browseReader.SubgraphByEntityIDs(ctx, projectID.String(), graphIDs)
	if err != nil {
		return nil, err
	}
	if graphData == nil {
		graphData = &query.GraphData{}
	}

	nodes, edges, resultTruncated := filterNeighborGraph(graphData, sourceIDs, neighbors, direction, types, effectiveLimit)
	return &GraphNeighborsResponse{
		Nodes:     nodes,
		Edges:     edges,
		Truncated: idsTruncated || limitTruncated || resultTruncated,
	}, nil
}

// GetGraphSubgraph returns the induced subgraph for a bounded entity-id set.
func (s *Service) GetGraphSubgraph(ctx context.Context, projectID, userID uuid.UUID, ids []string) (*GraphSubgraphResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	effectiveIDs, _ := clampStringList(cleanStringList(ids), graphExplorerMaxSubgraphIDs)
	graphData, err := s.browseReader.SubgraphByEntityIDs(ctx, projectID.String(), effectiveIDs)
	if err != nil {
		return nil, err
	}
	if graphData == nil {
		graphData = &query.GraphData{}
	}
	return &GraphSubgraphResponse{
		Nodes: explorerNodesFromQuery(graphData.Nodes),
		Edges: graphEdgesFromQuery(graphData.Edges),
	}, nil
}

// GetGraphCommunityMembers returns a community's top-degree members subgraph.
func (s *Service) GetGraphCommunityMembers(ctx context.Context, projectID, userID uuid.UUID, communityID string, limit int) (*GraphSubgraphResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	effectiveLimit, _ := clampExplorerInt(limit, graphExplorerDefaultMemberLimit, graphExplorerMaxMemberLimit)
	graphData, err := s.browseReader.CommunityMembers(ctx, projectID.String(), communityID, effectiveLimit)
	if err != nil {
		return nil, err
	}
	if graphData == nil {
		graphData = &query.GraphData{}
	}
	return &GraphSubgraphResponse{
		Nodes: explorerNodesFromQuery(graphData.Nodes),
		Edges: graphEdgesFromQuery(graphData.Edges),
	}, nil
}

// GetGraphAllPaths returns bounded paths between two entities.
func (s *Service) GetGraphAllPaths(ctx context.Context, projectID, userID uuid.UUID, fromID, toID string, maxDepth, limit int) (*GraphAllPathsResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if s.traversalReader == nil || s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	effectiveDepth, depthTruncated := clampExplorerInt(maxDepth, graphExplorerDefaultPathDepth, graphExplorerMaxPathDepth)
	effectiveLimit, limitTruncated := clampExplorerInt(limit, graphExplorerDefaultPathLimit, graphExplorerMaxPathLimit)

	// FindAllPaths speaks the property-id / qualified_name namespace, while the
	// explorer hands us elementIds. Resolve first; inputs that don't resolve pass
	// through untouched so Console/template users can query by qualified name.
	fromKey, toKey := fromID, toID
	resolved, err := s.browseReader.ResolveElementIDs(ctx, projectID.String(), []string{fromID, toID})
	if err != nil {
		return nil, err
	}
	if key, ok := resolved[fromID]; ok {
		fromKey = key
	}
	if key, ok := resolved[toID]; ok {
		toKey = key
	}

	paths, err := s.traversalReader.FindAllPaths(ctx, projectID.String(), fromKey, toKey, effectiveDepth, effectiveLimit)
	if err != nil {
		return nil, err
	}
	respPaths := make([]GraphPath, 0, len(paths))
	for _, path := range paths {
		respPaths = append(respPaths, graphPathFromQuery(path))
	}
	return &GraphAllPathsResponse{
		Paths:     respPaths,
		Truncated: depthTruncated || limitTruncated || len(respPaths) >= effectiveLimit,
	}, nil
}

func parseGraphSchema(raw string) GraphSchemaResponse {
	var resp GraphSchemaResponse
	section := ""
	relCounts := make(map[string]int)
	relOrder := make([]string, 0)
	propertySeen := make(map[string]bool)

	for _, line := range strings.Split(raw, "\n") {
		line = strings.TrimSpace(line)
		switch line {
		case "## 节点类型":
			section = "labels"
			continue
		case "## 关系类型":
			section = "relationships"
			continue
		case "## 常用属性":
			section = "properties"
			continue
		case "## 查询示例":
			section = ""
			continue
		}
		if line == "" {
			continue
		}

		switch section {
		case "labels":
			if m := graphSchemaLabelLineRE.FindStringSubmatch(line); len(m) == 3 {
				resp.Labels = append(resp.Labels, GraphSchemaCount{Name: graphSchemaLabelName(m[1]), Count: atoiDefault(m[2])})
			}
		case "relationships":
			if m := graphSchemaRelLineRE.FindStringSubmatch(line); len(m) == 3 {
				name := strings.TrimSpace(m[1])
				if name == "" {
					continue
				}
				if _, ok := relCounts[name]; !ok {
					relOrder = append(relOrder, name)
				}
				relCounts[name] += atoiDefault(m[2])
			}
		case "properties":
			if !strings.HasPrefix(line, "- ") {
				continue
			}
			key := graphSchemaPropertyKey(strings.TrimPrefix(line, "- "))
			if key == "" || propertySeen[key] {
				continue
			}
			propertySeen[key] = true
			resp.PropertyKeys = append(resp.PropertyKeys, key)
		}
	}
	for _, name := range relOrder {
		resp.RelationshipTypes = append(resp.RelationshipTypes, GraphSchemaCount{Name: name, Count: relCounts[name]})
	}
	return resp
}

func graphSchemaLabelName(raw string) string {
	raw = strings.TrimSpace(raw)
	if open := strings.Index(raw, "["); open >= 0 {
		if close := strings.Index(raw[open+1:], "]"); close >= 0 {
			inside := raw[open+1 : open+1+close]
			for _, field := range strings.Fields(inside) {
				field = strings.Trim(field, ",")
				if field != "" && field != "Entity" {
					return field
				}
			}
		}
	}
	raw = strings.Trim(raw, "[]")
	for _, field := range strings.Fields(raw) {
		field = strings.Trim(field, ",")
		if field != "" && field != "Entity" {
			return field
		}
	}
	return raw
}

func graphSchemaPropertyKey(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	fields := strings.Fields(raw)
	if len(fields) == 0 {
		return ""
	}
	key := fields[0]
	if idx := strings.Index(key, "("); idx >= 0 {
		key = key[:idx]
	}
	return strings.TrimSpace(key)
}

func graphTypeCountsFromQuery(counts []query.TypeCount) []GraphTypeCount {
	out := make([]GraphTypeCount, 0, len(counts))
	for _, count := range counts {
		out = append(out, GraphTypeCount{Type: count.Type, Count: count.Count})
	}
	return out
}

func graphPathFromQuery(path query.GraphPath) GraphPath {
	nodes := make([]GraphPathNode, 0, len(path.Nodes))
	for _, node := range path.Nodes {
		nodes = append(nodes, GraphPathNode{
			ID:            node.ID,
			ElementID:     node.ElementID,
			Name:          node.Name,
			Type:          node.Type,
			QualifiedName: node.QualifiedName,
		})
	}
	return GraphPath{Nodes: nodes, EdgeTypes: path.EdgeTypes, Depth: path.Depth}
}

// explorerHeavyProps are node properties stripped from explorer responses — the
// embedding vector alone is hundreds of floats per node and belongs to the RAG
// layer, not an interactive canvas payload.
var explorerHeavyProps = []string{"embedding"}

func explorerNodeFromQuery(n query.GraphNode) GraphNode {
	node := graphNodeFromQuery(n)
	if node.Properties == nil {
		return node
	}
	props := make(map[string]any, len(node.Properties))
	for k, v := range node.Properties {
		props[k] = v
	}
	for _, key := range explorerHeavyProps {
		delete(props, key)
	}
	node.Properties = props
	return node
}

func explorerNodesFromQuery(nodes []query.GraphNode) []GraphNode {
	out := make([]GraphNode, 0, len(nodes))
	for _, n := range nodes {
		out = append(out, explorerNodeFromQuery(n))
	}
	return out
}

func filterNeighborGraph(graphData *query.GraphData, sourceIDs []string, neighbors map[string][]string, direction string, types []string, limitPerNode int) ([]GraphNode, []GraphEdge, bool) {
	sourceSet := stringSet(sourceIDs)
	neighborSets := make(map[string]map[string]bool, len(neighbors))
	for source, ids := range neighbors {
		neighborSets[source] = stringSet(ids)
	}
	allowedTypes := stringSet(cleanStringList(types))
	direction = strings.ToLower(strings.TrimSpace(direction))
	if direction == "" {
		direction = "both"
	}

	nodeByID := make(map[string]query.GraphNode, len(graphData.Nodes))
	for _, node := range graphData.Nodes {
		nodeByID[node.ID] = node
	}
	includedNodeIDs := make(map[string]bool)
	for _, sourceID := range sourceIDs {
		if _, ok := nodeByID[sourceID]; ok {
			includedNodeIDs[sourceID] = true
		}
	}

	counts := make(map[string]int)
	seenEdges := make(map[string]bool)
	filteredEdges := make([]GraphEdge, 0)
	truncated := false
	for _, edge := range graphData.Edges {
		if len(allowedTypes) > 0 && !allowedTypes[edge.Type] {
			continue
		}
		sourceID, ok := neighborEdgeSource(edge, sourceSet, neighborSets, direction)
		if !ok {
			continue
		}
		if limitPerNode > 0 && counts[sourceID] >= limitPerNode {
			truncated = true
			continue
		}
		counts[sourceID]++
		key := edge.Source + "\x00" + edge.Target + "\x00" + edge.Type
		if seenEdges[key] {
			continue
		}
		seenEdges[key] = true
		filteredEdges = append(filteredEdges, GraphEdge{
			Source:     edge.Source,
			Target:     edge.Target,
			Type:       edge.Type,
			Properties: edge.Properties,
		})
		includedNodeIDs[edge.Source] = true
		includedNodeIDs[edge.Target] = true
	}

	nodes := make([]GraphNode, 0, len(includedNodeIDs))
	for _, id := range sortedKeys(includedNodeIDs) {
		if node, ok := nodeByID[id]; ok {
			nodes = append(nodes, explorerNodeFromQuery(node))
		}
	}
	return nodes, filteredEdges, truncated
}

func neighborEdgeSource(edge query.GraphEdge, sourceSet map[string]bool, neighborSets map[string]map[string]bool, direction string) (string, bool) {
	for source := range sourceSet {
		neighbors := neighborSets[source]
		if len(neighbors) == 0 {
			continue
		}
		switch direction {
		case "out":
			if edge.Source == source && neighbors[edge.Target] {
				return source, true
			}
		case "in":
			if edge.Target == source && neighbors[edge.Source] {
				return source, true
			}
		default:
			if edge.Source == source && neighbors[edge.Target] {
				return source, true
			}
			if edge.Target == source && neighbors[edge.Source] {
				return source, true
			}
		}
	}
	return "", false
}

func graphExplorerNeighborSubgraphIDs(sourceIDs []string, neighbors map[string][]string) []string {
	seen := make(map[string]bool)
	out := make([]string, 0, len(sourceIDs))
	for _, id := range sourceIDs {
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	for _, sourceID := range sourceIDs {
		for _, neighborID := range neighbors[sourceID] {
			neighborID = strings.TrimSpace(neighborID)
			if neighborID == "" || seen[neighborID] {
				continue
			}
			seen[neighborID] = true
			out = append(out, neighborID)
		}
	}
	return out
}

func cleanStringList(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value != "" {
			out = append(out, value)
		}
	}
	return out
}

func clampStringList(values []string, maxItems int) ([]string, bool) {
	if len(values) <= maxItems {
		return values, false
	}
	return values[:maxItems], true
}

func clampExplorerInt(value, defaultValue, maxValue int) (int, bool) {
	if value <= 0 {
		return defaultValue, false
	}
	if value > maxValue {
		return maxValue, true
	}
	return value, false
}

func stringSet(values []string) map[string]bool {
	out := make(map[string]bool, len(values))
	for _, value := range values {
		if value != "" {
			out[value] = true
		}
	}
	return out
}

func sortedKeys(values map[string]bool) []string {
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func atoiDefault(raw string) int {
	n, _ := strconv.Atoi(strings.TrimSpace(raw))
	return n
}
