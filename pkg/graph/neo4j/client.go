// Package neo4j provides Neo4j graph database client.
package neo4j

import (
	"context"
	"fmt"
	"log/slog"
	"sort"
	"strings"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// Client wraps the Neo4j driver with application-specific methods.
type Client struct {
	driver   neo4j.DriverWithContext
	database string
}

// NewClient creates a new Neo4j client.
func NewClient(cfg config.Neo4jConfig) (*Client, error) {
	driver, err := neo4j.NewDriverWithContext(
		cfg.URI,
		neo4j.BasicAuth(cfg.Username, cfg.Password, ""),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create Neo4j driver: %w", err)
	}

	return &Client{
		driver:   driver,
		database: cfg.Database,
	}, nil
}

// Ping verifies connectivity to Neo4j.
func (c *Client) Ping(ctx context.Context) error {
	return c.driver.VerifyConnectivity(ctx)
}

// Close closes the Neo4j driver.
func (c *Client) Close(ctx context.Context) error {
	return c.driver.Close(ctx)
}

// ExecuteRead executes a read transaction.
func (c *Client) ExecuteRead(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error) {
	session := c.driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: c.database,
		AccessMode:   neo4j.AccessModeRead,
	})
	defer session.Close(ctx)

	return session.ExecuteRead(ctx, work)
}

// ExecuteWrite executes a write transaction.
func (c *Client) ExecuteWrite(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error) {
	session := c.driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: c.database,
		AccessMode:   neo4j.AccessModeWrite,
	})
	defer session.Close(ctx)

	return session.ExecuteWrite(ctx, work)
}

// GetProjectGraph retrieves the graph data for a project.
func (c *Client) GetProjectGraph(ctx context.Context, projectID string, maxNodes int) (*GraphData, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Query nodes
		nodesQuery := `
			MATCH (n)
			WHERE n.project_id = $projectId
			RETURN n, elementId(n) AS eid
			LIMIT $maxNodes
		`
		nodesResult, err := tx.Run(ctx, nodesQuery, map[string]any{
			"projectId": projectID,
			"maxNodes":  maxNodes,
		})
		if err != nil {
			return nil, err
		}

		nodes := make([]Node, 0)
		nodeIDs := make([]string, 0)
		for nodesResult.Next(ctx) {
			record := nodesResult.Record()
			nodeVal, _ := record.Get("n")
			eid, _ := record.Get("eid")
			if node, ok := nodeVal.(neo4j.Node); ok {
				id := fmt.Sprintf("%v", eid)
				nodes = append(nodes, mapNeo4jNodeWithID(node, id))
				nodeIDs = append(nodeIDs, id)
			}
		}

		if err := nodesResult.Err(); err != nil {
			return nil, err
		}

		// Query edges
		edgesQuery := `
			MATCH (a)-[r]->(b)
			WHERE a.project_id = $projectId AND b.project_id = $projectId
				AND elementId(a) IN $nodeIds AND elementId(b) IN $nodeIds
			RETURN elementId(a) AS source, elementId(b) AS target, type(r) AS type, properties(r) AS properties
			LIMIT $maxEdges
		`
		edgesResult, err := tx.Run(ctx, edgesQuery, map[string]any{
			"projectId": projectID,
			"maxEdges":  maxNodes * 3, // Approximate edge count
			"nodeIds":   nodeIDs,
		})
		if err != nil {
			return nil, err
		}

		edges := make([]Edge, 0)
		for edgesResult.Next(ctx) {
			record := edgesResult.Record()
			source, _ := record.Get("source")
			target, _ := record.Get("target")
			edgeType, _ := record.Get("type")
			props, _ := record.Get("properties")

			edge := Edge{
				Source: fmt.Sprintf("%v", source),
				Target: fmt.Sprintf("%v", target),
				Type:   fmt.Sprintf("%v", edgeType),
			}

			if propsMap, ok := props.(map[string]any); ok {
				edge.Properties = propsMap
			}

			edges = append(edges, edge)
		}

		if err := edgesResult.Err(); err != nil {
			return nil, err
		}

		return &GraphData{
			Nodes: nodes,
			Edges: edges,
		}, nil
	})

	if err != nil {
		return nil, err
	}

	return result.(*GraphData), nil
}

// EnsureIndexes creates recommended indexes for the graph schema.
func (c *Client) EnsureIndexes(ctx context.Context) error {
	indexes := []string{
		"CREATE INDEX idx_entity_project_id IF NOT EXISTS FOR (n:Entity) ON (n.project_id, n.id)",
		"CREATE INDEX idx_package_project IF NOT EXISTS FOR (p:Package) ON (p.project_id)",
		"CREATE INDEX idx_function_project IF NOT EXISTS FOR (f:Function) ON (f.project_id)",
		"CREATE INDEX idx_struct_project IF NOT EXISTS FOR (s:Struct) ON (s.project_id)",
		"CREATE INDEX idx_interface_project IF NOT EXISTS FOR (i:Interface) ON (i.project_id)",
	}

	for _, idx := range indexes {
		_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
			_, err := tx.Run(ctx, idx, nil)
			return nil, err
		})
		if err != nil {
			slog.Warn("Failed to create index", "query", idx, "error", err)
		}
	}

	return nil
}

// mapNeo4jNode converts a Neo4j node to our Node type.
func mapNeo4jNode(n neo4j.Node) Node {
	nodeType := "Unknown"
	if len(n.Labels) > 0 {
		nodeType = n.Labels[0]
	}

	props := make(map[string]any)
	for k, v := range n.Props {
		props[k] = v
	}

	id := ""
	if idVal, ok := props["id"]; ok {
		id = fmt.Sprintf("%v", idVal)
	}

	name := ""
	if nameVal, ok := props["name"]; ok {
		name = fmt.Sprintf("%v", nameVal)
	}

	return Node{
		ID:         id,
		Type:       nodeType,
		Name:       name,
		Properties: props,
	}
}

func mapNeo4jNodeWithID(n neo4j.Node, idOverride string) Node {
	node := mapNeo4jNode(n)
	if strings.TrimSpace(idOverride) != "" {
		node.ID = idOverride
	}
	return node
}

// GraphData represents graph query results.
type GraphData struct {
	Nodes []Node `json:"nodes"`
	Edges []Edge `json:"edges"`
}

// Node represents a graph node.
type Node struct {
	ID         string         `json:"id"`
	Type       string         `json:"type"`
	Name       string         `json:"name"`
	Properties map[string]any `json:"properties,omitempty"`
}

// Edge represents a graph edge.
type Edge struct {
	Source     string         `json:"source"`
	Target     string         `json:"target"`
	Type       string         `json:"type"`
	Properties map[string]any `json:"properties,omitempty"`
}

// GraphInsights stores project-level hotspot analytics derived from graph data.
type GraphInsights struct {
	Summary           GraphInsightsSummary
	HotLibraries      []HotspotItem
	HotPackages       []HotspotItem
	HotFiles          []HotspotItem
	HotFunctions      []HotspotItem
	CrossPackageCalls []CallPairItem
	EntryFunctions    []HotspotItem
	CyclicPackages    []CycleItem
}

// GraphInsightsSummary stores coarse project-level graph counts.
type GraphInsightsSummary struct {
	Packages   int
	Functions  int
	Methods    int
	Calls      int
	References int
}

// HotspotItem is a ranked entity insight entry.
type HotspotItem struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	EntityCount   int
	IncomingCalls int
	OutgoingCalls int
	References    int
	Score         int
}

// CallPairItem represents a ranked cross-group call pair.
type CallPairItem struct {
	Source string
	Target string
	Calls  int
	Score  int
}

// CycleItem represents a bidirectional package dependency.
type CycleItem struct {
	Left       string
	Right      string
	CallsLeft  int
	CallsRight int
	Score      int
}

// InsightSelector identifies a clicked insight item.
type InsightSelector struct {
	Kind   string
	ID     string
	Key    string
	Target string
}

// InsightDrilldown stores incoming/outgoing detail for a selected insight item.
type InsightDrilldown struct {
	Kind     string
	Title    string
	Subtitle string
	Outgoing []DrilldownLink
	Incoming []DrilldownLink
}

// DrilldownLink is a generic incoming/outgoing relation entry.
type DrilldownLink struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	Calls         int
}

// GetProjectInsights derives ranked hotspot analytics for a project.
func (c *Client) GetProjectInsights(ctx context.Context, projectID string, limit int) (*GraphInsights, error) {
	if limit <= 0 {
		limit = 5
	}

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		summary, err := readInsightsSummary(ctx, tx, projectID)
		if err != nil {
			return nil, err
		}
		hotLibraries, err := readHotspotItems(ctx, tx, hotLibrariesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		hotPackages, err := readHotspotItems(ctx, tx, hotPackagesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		hotFiles, err := readHotspotItems(ctx, tx, hotFilesQuery, projectID, limit)
		if err != nil {
			return nil, err
		}
		functionCandidateLimit := limit * 24
		if functionCandidateLimit < limit {
			functionCandidateLimit = limit
		}
		functionMetrics, err := readFunctionMetrics(ctx, tx, projectID, functionCandidateLimit)
		if err != nil {
			return nil, err
		}
		candidateLimit := limit * 24
		if candidateLimit < limit {
			candidateLimit = limit
		}
		crossPackageCalls, err := readCallPairs(ctx, tx, crossPackageCallsQuery, projectID, candidateLimit)
		if err != nil {
			return nil, err
		}
		return &GraphInsights{
			Summary:           summary,
			HotLibraries:      hotLibraries,
			HotPackages:       hotPackages,
			HotFiles:          hotFiles,
			HotFunctions:      deriveHotFunctions(functionMetrics, limit),
			CrossPackageCalls: trimCallPairs(crossPackageCalls, limit),
			EntryFunctions:    deriveEntryFunctions(functionMetrics, limit),
			CyclicPackages:    deriveCycles(crossPackageCalls, limit),
		}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*GraphInsights), nil
}

// GetInsightDrilldown returns incoming/outgoing detail for a selected insight.
func (c *Client) GetInsightDrilldown(ctx context.Context, projectID string, selector InsightSelector, limit int) (*InsightDrilldown, error) {
	if limit <= 0 {
		limit = 12
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		switch selector.Kind {
		case "function":
			return readFunctionDrilldown(ctx, tx, projectID, selector.ID, limit)
		case "package":
			return readPackageDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "library":
			return readLibraryDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "file":
			return readFileDrilldown(ctx, tx, projectID, selector.Key, limit)
		case "cross_package":
			return readPackagePairDrilldown(ctx, tx, projectID, selector.Key, selector.Target, limit, "cross_package")
		case "cycle":
			return readPackagePairDrilldown(ctx, tx, projectID, selector.Key, selector.Target, limit, "cycle")
		default:
			return nil, fmt.Errorf("unsupported drilldown kind: %s", selector.Kind)
		}
	})
	if err != nil {
		return nil, err
	}
	return result.(*InsightDrilldown), nil
}

const hotLibrariesQuery = `
	MATCH (p:Package)
	WHERE p.project_id = $projectId
	WITH p,
		CASE
			WHEN coalesce(p.qualified_name, '') CONTAINS '/' THEN split(p.qualified_name, '/')[0]
			WHEN coalesce(p.qualified_name, '') CONTAINS '.' THEN split(p.qualified_name, '.')[0]
			WHEN coalesce(p.name, '') <> '' THEN p.name
			ELSE 'unknown'
		END AS library
	OPTIONAL MATCH (p)-[:CONTAINS]->(member)
	WHERE member.project_id = $projectId
	WITH library, collect(DISTINCT member) AS members, count(DISTINCT member) AS entity_count
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(member)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (member)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		'' AS id,
		library AS name,
		library AS qualified_name,
		'' AS file,
		'Library' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const hotPackagesQuery = `
	MATCH (p:Package)
	WHERE p.project_id = $projectId
	OPTIONAL MATCH (p)-[:CONTAINS]->(member)
	WHERE member.project_id = $projectId
	WITH p, collect(DISTINCT member) AS members, count(DISTINCT member) AS entity_count
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(member)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH members
		UNWIND members AS member
		OPTIONAL MATCH (member)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		coalesce(toString(elementId(p)), '') AS id,
		coalesce(p.name, 'unknown') AS name,
		coalesce(p.qualified_name, p.name, '') AS qualified_name,
		'' AS file,
		'Package' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const hotFilesQuery = `
	MATCH (n:Entity)
	WHERE n.project_id = $projectId
		AND coalesce(trim(toString(n.file)), '') <> ''
	WITH
		CASE
			WHEN toString(n.file) CONTAINS ':' THEN split(toString(n.file), ':')[0]
			ELSE toString(n.file)
		END AS file,
		collect(DISTINCT n) AS nodes,
		count(DISTINCT n) AS entity_count
	CALL {
		WITH nodes
		UNWIND nodes AS node
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(node)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH nodes
		UNWIND nodes AS node
		OPTIONAL MATCH (node)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		'' AS id,
		file AS name,
		'' AS qualified_name,
		file AS file,
		'File' AS node_type,
		entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		entity_count + incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS score
	ORDER BY score DESC, entity_count DESC, name ASC
	LIMIT $limit
`

const functionMetricsQuery = `
	MATCH (n:Entity)
	WHERE n.project_id = $projectId
		AND any(label IN labels(n) WHERE label IN ['Function', 'Method'])
	CALL {
		WITH n
		OPTIONAL MATCH (caller)-[r:CALLS|REFERENCES]->(n)
		WHERE caller.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS incoming_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS incoming_refs
	}
	CALL {
		WITH n
		OPTIONAL MATCH (n)-[r:CALLS|REFERENCES]->(callee)
		WHERE callee.project_id = $projectId
		RETURN
			count(CASE WHEN type(r) = 'CALLS' THEN 1 END) AS outgoing_calls,
			count(CASE WHEN type(r) = 'REFERENCES' THEN 1 END) AS outgoing_refs
	}
	RETURN
		coalesce(toString(elementId(n)), '') AS id,
		coalesce(n.name, 'unknown') AS name,
		coalesce(n.qualified_name, n.name, '') AS qualified_name,
		coalesce(toString(n.file), '') AS file,
		coalesce([label IN labels(n) WHERE label <> 'Entity'][0], 'Function') AS node_type,
		1 AS entity_count,
		incoming_calls,
		outgoing_calls,
		incoming_refs + outgoing_refs AS references,
		incoming_calls + outgoing_calls + incoming_refs + outgoing_refs AS activity_score,
		CASE
			WHEN outgoing_calls <= 0 THEN 0
			ELSE outgoing_calls * 3 - incoming_calls
		END AS entry_score,
		incoming_calls + outgoing_calls + incoming_refs + outgoing_refs +
			CASE
				WHEN outgoing_calls <= 0 THEN 0
				ELSE outgoing_calls * 3 - incoming_calls
			END AS rank_score
	ORDER BY rank_score DESC, outgoing_calls DESC, incoming_calls DESC, name ASC
	LIMIT $limit
`

var crossPackageCallsQuery = fmt.Sprintf(`
	MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
	WHERE src.project_id = $projectId
		AND dst.project_id = $projectId
	WITH %s AS source,
	     %s AS target,
	     count(r) AS calls
	WHERE source <> target
		AND source <> ''
		AND target <> ''
	RETURN source, target, calls, calls AS score
	ORDER BY calls DESC, source ASC, target ASC
	LIMIT $limit
`, entityPackageExpr("src"), entityPackageExpr("dst"))

var cyclicPackagesQuery = fmt.Sprintf(`
	MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
	WHERE src.project_id = $projectId
		AND dst.project_id = $projectId
	WITH %s AS source,
	     %s AS target,
	     count(r) AS calls
	WHERE source <> target
		AND source <> ''
		AND target <> ''
	ORDER BY calls DESC, source ASC, target ASC
	LIMIT 120
	WITH collect({source: source, target: target, calls: calls}) AS pairs
	UNWIND pairs AS pair
	UNWIND pairs AS reverse
	WITH pair, reverse
	WHERE pair.source = reverse.target
		AND pair.target = reverse.source
		AND pair.source < pair.target
	RETURN
		pair.source AS left,
		pair.target AS right,
		pair.calls AS calls_left,
		reverse.calls AS calls_right,
		pair.calls + reverse.calls AS score
	ORDER BY score DESC, left ASC, right ASC
	LIMIT $limit
`, entityPackageExpr("src"), entityPackageExpr("dst"))

func readInsightsSummary(ctx context.Context, tx neo4j.ManagedTransaction, projectID string) (GraphInsightsSummary, error) {
	query := `
		CALL {
			MATCH (p:Package) WHERE p.project_id = $projectId
			RETURN count(p) AS packages
		}
		CALL {
			MATCH (f:Function) WHERE f.project_id = $projectId
			RETURN count(f) AS functions
		}
		CALL {
			MATCH (m:Method) WHERE m.project_id = $projectId
			RETURN count(m) AS methods
		}
		CALL {
			MATCH ()-[r:CALLS]->()
			WHERE startNode(r).project_id = $projectId
			RETURN count(r) AS calls
		}
		CALL {
			MATCH ()-[r:REFERENCES]->()
			WHERE startNode(r).project_id = $projectId
			RETURN count(r) AS references
		}
		RETURN packages, functions, methods, calls, references
	`
	cursor, err := tx.Run(ctx, query, map[string]any{"projectId": projectID})
	if err != nil {
		return GraphInsightsSummary{}, err
	}
	record, err := cursor.Single(ctx)
	if err != nil {
		return GraphInsightsSummary{}, err
	}
	return GraphInsightsSummary{
		Packages:   asInt(record, "packages"),
		Functions:  asInt(record, "functions"),
		Methods:    asInt(record, "methods"),
		Calls:      asInt(record, "calls"),
		References: asInt(record, "references"),
	}, nil
}

func readHotspotItems(ctx context.Context, tx neo4j.ManagedTransaction, query, projectID string, limit int) ([]HotspotItem, error) {
	cursor, err := tx.Run(ctx, query, map[string]any{
		"projectId": projectID,
		"limit":     limit,
	})
	if err != nil {
		return nil, err
	}

	items := make([]HotspotItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, HotspotItem{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			EntityCount:   asInt(record, "entity_count"),
			IncomingCalls: asInt(record, "incoming_calls"),
			OutgoingCalls: asInt(record, "outgoing_calls"),
			References:    asInt(record, "references"),
			Score:         asInt(record, "score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func readFunctionMetrics(ctx context.Context, tx neo4j.ManagedTransaction, projectID string, limit int) ([]HotspotItem, error) {
	cursor, err := tx.Run(ctx, functionMetricsQuery, map[string]any{
		"projectId": projectID,
		"limit":     limit,
	})
	if err != nil {
		return nil, err
	}

	items := make([]HotspotItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, HotspotItem{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			EntityCount:   asInt(record, "entity_count"),
			IncomingCalls: asInt(record, "incoming_calls"),
			OutgoingCalls: asInt(record, "outgoing_calls"),
			References:    asInt(record, "references"),
			Score:         asInt(record, "activity_score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}


func readCallPairs(ctx context.Context, tx neo4j.ManagedTransaction, query, projectID string, limit int) ([]CallPairItem, error) {
	cursor, err := tx.Run(ctx, query, map[string]any{"projectId": projectID, "limit": limit})
	if err != nil {
		return nil, err
	}
	items := make([]CallPairItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, CallPairItem{
			Source: asString(record, "source"),
			Target: asString(record, "target"),
			Calls:  asInt(record, "calls"),
			Score:  asInt(record, "score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func readCycles(ctx context.Context, tx neo4j.ManagedTransaction, query, projectID string, limit int) ([]CycleItem, error) {
	cursor, err := tx.Run(ctx, query, map[string]any{"projectId": projectID, "limit": limit})
	if err != nil {
		return nil, err
	}
	items := make([]CycleItem, 0, limit)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, CycleItem{
			Left:       asString(record, "left"),
			Right:      asString(record, "right"),
			CallsLeft:  asInt(record, "calls_left"),
			CallsRight: asInt(record, "calls_right"),
			Score:      asInt(record, "score"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func trimCallPairs(items []CallPairItem, limit int) []CallPairItem {
	if limit <= 0 || len(items) <= limit {
		return items
	}
	return items[:limit]
}

func deriveCycles(items []CallPairItem, limit int) []CycleItem {
	if len(items) == 0 || limit <= 0 {
		return nil
	}

	lookup := make(map[string]int, len(items))
	for _, item := range items {
		lookup[item.Source+"\x00"+item.Target] = item.Calls
	}

	cycles := make([]CycleItem, 0, limit)
	seen := make(map[string]struct{}, limit)
	for _, item := range items {
		reverseCalls, ok := lookup[item.Target+"\x00"+item.Source]
		if !ok {
			continue
		}
		left, right := item.Source, item.Target
		callsLeft, callsRight := item.Calls, reverseCalls
		if right < left {
			left, right = right, left
			callsLeft, callsRight = reverseCalls, item.Calls
		}
		key := left + "\x00" + right
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		cycles = append(cycles, CycleItem{
			Left:       left,
			Right:      right,
			CallsLeft:  callsLeft,
			CallsRight: callsRight,
			Score:      callsLeft + callsRight,
		})
	}

	sort.Slice(cycles, func(i, j int) bool {
		if cycles[i].Score != cycles[j].Score {
			return cycles[i].Score > cycles[j].Score
		}
		if cycles[i].Left != cycles[j].Left {
			return cycles[i].Left < cycles[j].Left
		}
		return cycles[i].Right < cycles[j].Right
	})

	if len(cycles) > limit {
		return cycles[:limit]
	}
	return cycles
}

func deriveHotFunctions(items []HotspotItem, limit int) []HotspotItem {
	ranked := append([]HotspotItem(nil), items...)
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].Score != ranked[j].Score {
			return ranked[i].Score > ranked[j].Score
		}
		if ranked[i].IncomingCalls != ranked[j].IncomingCalls {
			return ranked[i].IncomingCalls > ranked[j].IncomingCalls
		}
		if ranked[i].OutgoingCalls != ranked[j].OutgoingCalls {
			return ranked[i].OutgoingCalls > ranked[j].OutgoingCalls
		}
		return ranked[i].QualifiedName < ranked[j].QualifiedName
	})
	if len(ranked) > limit {
		return ranked[:limit]
	}
	return ranked
}

func deriveEntryFunctions(items []HotspotItem, limit int) []HotspotItem {
	ranked := make([]HotspotItem, 0, len(items))
	for _, item := range items {
		if item.OutgoingCalls <= 0 {
			continue
		}
		clone := item
		clone.Score = item.OutgoingCalls*3 - item.IncomingCalls
		ranked = append(ranked, clone)
	}
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].Score != ranked[j].Score {
			return ranked[i].Score > ranked[j].Score
		}
		if ranked[i].OutgoingCalls != ranked[j].OutgoingCalls {
			return ranked[i].OutgoingCalls > ranked[j].OutgoingCalls
		}
		if ranked[i].IncomingCalls != ranked[j].IncomingCalls {
			return ranked[i].IncomingCalls < ranked[j].IncomingCalls
		}
		return ranked[i].QualifiedName < ranked[j].QualifiedName
	})
	if len(ranked) > limit {
		return ranked[:limit]
	}
	return ranked
}

func readFunctionDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, elementID string, limit int) (*InsightDrilldown, error) {
	metaQuery := `
		MATCH (n)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId
		RETURN coalesce(n.qualified_name, n.name, 'unknown') AS title,
		       coalesce([label IN labels(n) WHERE label <> 'Entity'][0], 'Function') AS node_type
	`
	meta, err := readSingleDrilldownMeta(ctx, tx, metaQuery, map[string]any{"projectId": projectID, "elementId": elementID})
	if err != nil {
		return nil, err
	}
	outgoing, err := readDrilldownLinks(ctx, tx, `
		MATCH (n)-[r:CALLS]->(target)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId AND target.project_id = $projectId
		RETURN coalesce(toString(elementId(target)), '') AS id,
		       coalesce(target.name, 'unknown') AS name,
		       coalesce(target.qualified_name, target.name, '') AS qualified_name,
		       coalesce(toString(target.file), '') AS file,
		       coalesce([label IN labels(target) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "elementId": elementID, "limit": limit})
	if err != nil {
		return nil, err
	}
	incoming, err := readDrilldownLinks(ctx, tx, `
		MATCH (source)-[r:CALLS]->(n)
		WHERE n.project_id = $projectId AND elementId(n) = $elementId AND source.project_id = $projectId
		RETURN coalesce(toString(elementId(source)), '') AS id,
		       coalesce(source.name, 'unknown') AS name,
		       coalesce(source.qualified_name, source.name, '') AS qualified_name,
		       coalesce(toString(source.file), '') AS file,
		       coalesce([label IN labels(source) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "elementId": elementID, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "function", Title: meta.Title, Subtitle: meta.Subtitle, Outgoing: outgoing, Incoming: incoming}, nil
}

func readPackageDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, qualifiedName string, limit int) (*InsightDrilldown, error) {
	title := qualifiedName
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_package,
		     %s AS target_package,
		     count(r) AS calls
		WHERE source_package = $qualifiedName
		  AND target_package <> $qualifiedName
		  AND target_package <> ''
		RETURN '' AS id,
		       target_package AS name,
		       target_package AS qualified_name,
		       '' AS file,
		       'Package' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "qualifiedName": qualifiedName, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_package,
		     %s AS target_package,
		     count(r) AS calls
		WHERE target_package = $qualifiedName
		  AND source_package <> $qualifiedName
		  AND source_package <> ''
		RETURN '' AS id,
		       source_package AS name,
		       source_package AS qualified_name,
		       '' AS file,
		       'Package' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "qualifiedName": qualifiedName, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "package", Title: title, Subtitle: "Package call view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readLibraryDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, library string, limit int) (*InsightDrilldown, error) {
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_library,
		     %s AS target_library,
		     count(r) AS calls
		WHERE source_library = $library
		  AND target_library <> $library
		  AND target_library <> ''
		RETURN '' AS id,
		       target_library AS name,
		       target_library AS qualified_name,
		       '' AS file,
		       'Library' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityLibraryExpr(entityPackageExpr("src")), entityLibraryExpr(entityPackageExpr("dst")))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "library": library, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		WITH %s AS source_library,
		     %s AS target_library,
		     count(r) AS calls
		WHERE target_library = $library
		  AND source_library <> $library
		  AND source_library <> ''
		RETURN '' AS id,
		       source_library AS name,
		       source_library AS qualified_name,
		       '' AS file,
		       'Library' AS node_type,
		       calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityLibraryExpr(entityPackageExpr("src")), entityLibraryExpr(entityPackageExpr("dst")))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "library": library, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "library", Title: library, Subtitle: "Library dependency view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readFileDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, file string, limit int) (*InsightDrilldown, error) {
	outgoing, err := readDrilldownLinks(ctx, tx, `
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) = $file
		  AND (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) <> $file
		RETURN '' AS id,
		       (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) AS name,
		       '' AS qualified_name,
		       (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) AS file,
		       'File' AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, file ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "file": file, "limit": limit})
	if err != nil {
		return nil, err
	}
	incoming, err := readDrilldownLinks(ctx, tx, `
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND (CASE WHEN toString(dst.file) CONTAINS ':' THEN split(toString(dst.file), ':')[0] ELSE toString(dst.file) END) = $file
		  AND (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) <> $file
		RETURN '' AS id,
		       (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) AS name,
		       '' AS qualified_name,
		       (CASE WHEN toString(src.file) CONTAINS ':' THEN split(toString(src.file), ':')[0] ELSE toString(src.file) END) AS file,
		       'File' AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, file ASC
		LIMIT $limit
	`, map[string]any{"projectId": projectID, "file": file, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: "file", Title: file, Subtitle: "File dependency view", Outgoing: outgoing, Incoming: incoming}, nil
}

func readPackagePairDrilldown(ctx context.Context, tx neo4j.ManagedTransaction, projectID, source, target string, limit int, kind string) (*InsightDrilldown, error) {
	outgoingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND %s = $source
		  AND %s = $target
		RETURN coalesce(toString(elementId(dst)), '') AS id,
		       coalesce(dst.name, 'unknown') AS name,
		       coalesce(dst.qualified_name, dst.name, '') AS qualified_name,
		       coalesce(toString(dst.file), '') AS file,
		       coalesce([label IN labels(dst) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	outgoing, err := readDrilldownLinks(ctx, tx, outgoingQuery, map[string]any{"projectId": projectID, "source": source, "target": target, "limit": limit})
	if err != nil {
		return nil, err
	}
	incomingQuery := fmt.Sprintf(`
		MATCH (src:Entity)-[r:CALLS]->(dst:Entity)
		WHERE src.project_id = $projectId
		  AND dst.project_id = $projectId
		  AND %s = $target
		  AND %s = $source
		RETURN coalesce(toString(elementId(src)), '') AS id,
		       coalesce(src.name, 'unknown') AS name,
		       coalesce(src.qualified_name, src.name, '') AS qualified_name,
		       coalesce(toString(src.file), '') AS file,
		       coalesce([label IN labels(src) WHERE label <> 'Entity'][0], 'Entity') AS node_type,
		       count(r) AS calls
		ORDER BY calls DESC, qualified_name ASC
		LIMIT $limit
	`, entityPackageExpr("src"), entityPackageExpr("dst"))
	incoming, err := readDrilldownLinks(ctx, tx, incomingQuery, map[string]any{"projectId": projectID, "source": source, "target": target, "limit": limit})
	if err != nil {
		return nil, err
	}
	return &InsightDrilldown{Kind: kind, Title: source + " -> " + target, Subtitle: "Outgoing and reverse call view", Outgoing: outgoing, Incoming: incoming}, nil
}

func entityPackageExpr(alias string) string {
	qualified := fmt.Sprintf("coalesce(%s.qualified_name, %s.name, '')", alias, alias)
	return fmt.Sprintf(`CASE
		WHEN %s = '' THEN 'unknown'
		WHEN %s CONTAINS '.(' THEN split(%s, '.(')[0]
		WHEN size(split(%s, '.')) > 1 THEN reduce(path = '', part IN split(%s, '.')[0..size(split(%s, '.'))-1] | path + CASE WHEN path = '' THEN '' ELSE '.' END + part)
		ELSE %s
	END`, qualified, qualified, qualified, qualified, qualified, qualified, qualified)
}

func entityLibraryExpr(packageExpr string) string {
	return fmt.Sprintf(`CASE
		WHEN %s CONTAINS '/' THEN split(%s, '/')[0]
		WHEN %s CONTAINS '.' THEN split(%s, '.')[0]
		ELSE %s
	END`, packageExpr, packageExpr, packageExpr, packageExpr, packageExpr)
}


type drilldownMeta struct {
	Title    string
	Subtitle string
}

func readSingleDrilldownMeta(ctx context.Context, tx neo4j.ManagedTransaction, query string, params map[string]any) (drilldownMeta, error) {
	cursor, err := tx.Run(ctx, query, params)
	if err != nil {
		return drilldownMeta{}, err
	}
	record, err := cursor.Single(ctx)
	if err != nil {
		return drilldownMeta{}, err
	}
	return drilldownMeta{
		Title:    asString(record, "title"),
		Subtitle: asString(record, "node_type"),
	}, nil
}

func readDrilldownLinks(ctx context.Context, tx neo4j.ManagedTransaction, query string, params map[string]any) ([]DrilldownLink, error) {
	cursor, err := tx.Run(ctx, query, params)
	if err != nil {
		return nil, err
	}
	items := make([]DrilldownLink, 0)
	for cursor.Next(ctx) {
		record := cursor.Record()
		items = append(items, DrilldownLink{
			ID:            asString(record, "id"),
			Name:          asString(record, "name"),
			QualifiedName: asString(record, "qualified_name"),
			File:          asString(record, "file"),
			NodeType:      asString(record, "node_type"),
			Calls:         asInt(record, "calls"),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func asString(record *neo4j.Record, key string) string {
	value, _ := record.Get(key)
	switch v := value.(type) {
	case string:
		return v
	case fmt.Stringer:
		return v.String()
	case nil:
		return ""
	default:
		return fmt.Sprintf("%v", v)
	}
}

func asInt(record *neo4j.Record, key string) int {
	value, _ := record.Get(key)
	switch v := value.(type) {
	case int:
		return v
	case int64:
		return int(v)
	case int32:
		return int(v)
	case float64:
		return int(v)
	case nil:
		return 0
	default:
		return 0
	}
}
