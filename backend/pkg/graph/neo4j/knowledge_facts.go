package neo4j

import (
	"context"
	"fmt"
	"strings"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

const (
	defaultKnowledgeFactsMaxNodes = 2000
	maxKnowledgeFactsMaxNodes     = 5000
)

var knowledgeFactNodeLabels = []string{
	"Package",
	"Module",
	"File",
	"Class",
	"Struct",
	"Interface",
	"Enum",
	"NamedType",
	"TypeAlias",
	"Function",
	"Method",
	"Field",
	"Constant",
	"Variable",
}

var knowledgeFactRelTypes = []string{
	"CONTAINS",
	"DEFINES",
	"DECLARES",
	"CALLS",
	"IMPORTS",
	"IMPLEMENTS",
	"EXTENDS",
	"EMBEDS",
	"REFERENCES",
	"RETURNS",
	"ACCEPTS",
	"READS",
	"WRITES",
	"INSTANTIATES",
	"ALIASES",
	"FIELD_OF_TYPE",
	"CONSTRAINS",
	"TYPE_PARAM_OF",
	"SENDS_TO",
	"RECEIVES_FROM",
	"CAPTURES",
	"LAUNCHES",
	"DEFERS",
	"TYPE_ASSERTS",
	"PROMOTES",
	"UNDERLYING",
	"CONVERTS_TO",
	"SELECTS",
	"PANICS_WITH",
	"OVERRIDES",
}

// GetProjectKnowledgeFacts returns a stable-ID code graph slice for the UA
// KnowledgeGraph producer. Unlike GetProjectGraph, this is not a UI sampler and
// does not use Neo4j elementId as the public node id.
func (c *Client) GetProjectKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*GraphData, error) {
	maxNodes = normalizeKnowledgeFactsMaxNodes(maxNodes)
	maxEdges := maxNodes * 4

	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		nodes, nodeIDs, err := queryProjectKnowledgeFactNodes(ctx, tx, projectID, maxNodes)
		if err != nil {
			return nil, err
		}
		if len(nodeIDs) == 0 {
			return &GraphData{}, nil
		}

		edges, err := queryProjectKnowledgeFactEdges(ctx, tx, projectID, nodeIDs, maxEdges)
		if err != nil {
			return nil, err
		}
		return &GraphData{Nodes: nodes, Edges: edges}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*GraphData), nil
}

func normalizeKnowledgeFactsMaxNodes(maxNodes int) int {
	if maxNodes <= 0 {
		return defaultKnowledgeFactsMaxNodes
	}
	if maxNodes > maxKnowledgeFactsMaxNodes {
		return maxKnowledgeFactsMaxNodes
	}
	return maxNodes
}

func queryProjectKnowledgeFactNodes(ctx context.Context, tx neo4j.ManagedTransaction, projectID string, maxNodes int) ([]Node, []string, error) {
	query := `
		MATCH (n:Entity)
		WHERE n.project_id = $projectId
		  AND NOT n:Deleted
		  AND n.id IS NOT NULL
		  AND trim(toString(n.id)) <> ''
		  AND any(label IN labels(n) WHERE label IN $nodeLabels)
		WITH n, [label IN labels(n) WHERE label <> 'Entity' AND label IN $nodeLabels][0] AS nodeType
		WHERE nodeType IS NOT NULL
		WITH n, nodeType,
			toString(n.id) AS stableId,
			toString(coalesce(n.qualified_name, n.name, n.id)) AS sortName,
			CASE nodeType
				WHEN 'Module' THEN 0
				WHEN 'Package' THEN 1
				WHEN 'File' THEN 2
				WHEN 'Class' THEN 3
				WHEN 'Struct' THEN 4
				WHEN 'Interface' THEN 5
				WHEN 'Enum' THEN 6
				WHEN 'NamedType' THEN 7
				WHEN 'TypeAlias' THEN 8
				WHEN 'Function' THEN 9
				WHEN 'Method' THEN 10
				WHEN 'Field' THEN 11
				WHEN 'Constant' THEN 12
				WHEN 'Variable' THEN 13
				ELSE 99
			END AS typeOrder
		RETURN n, stableId
		ORDER BY typeOrder ASC, toLower(sortName) ASC, stableId ASC
		LIMIT $maxNodes
	`
	cursor, err := tx.Run(ctx, query, map[string]any{
		"projectId":  projectID,
		"nodeLabels": knowledgeFactNodeLabels,
		"maxNodes":   maxNodes,
	})
	if err != nil {
		return nil, nil, fmt.Errorf("knowledge facts node query failed: %w", err)
	}

	nodes := make([]Node, 0, maxNodes)
	nodeIDs := make([]string, 0, maxNodes)
	seen := map[string]struct{}{}
	for cursor.Next(ctx) {
		record := cursor.Record()
		nodeVal, _ := record.Get("n")
		node, ok := nodeVal.(neo4j.Node)
		if !ok {
			continue
		}
		mapped := mapNeo4jNode(node)
		if strings.TrimSpace(mapped.ID) == "" {
			continue
		}
		id := mapped.ID
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		nodes = append(nodes, mapped)
		nodeIDs = append(nodeIDs, id)
	}
	if err := cursor.Err(); err != nil {
		return nil, nil, err
	}
	return nodes, nodeIDs, nil
}

func queryProjectKnowledgeFactEdges(ctx context.Context, tx neo4j.ManagedTransaction, projectID string, nodeIDs []string, maxEdges int) ([]Edge, error) {
	query := `
		UNWIND $nodeIds AS sourceId
		MATCH (a:Entity {project_id: $projectId, id: sourceId})-[r]->(b:Entity {project_id: $projectId})
		WHERE NOT a:Deleted
		  AND NOT b:Deleted
		  AND type(r) IN $relTypes
		  AND b.id IN $nodeIds
		  AND a.id <> b.id
		WITH
			toString(a.id) AS source,
			toString(b.id) AS target,
			type(r) AS relType,
			properties(r) AS properties
		RETURN source, target, relType, properties
		ORDER BY
			CASE relType
				WHEN 'CONTAINS' THEN 0
				WHEN 'DEFINES' THEN 1
				WHEN 'DECLARES' THEN 2
				WHEN 'IMPORTS' THEN 3
				WHEN 'CALLS' THEN 10
				WHEN 'IMPLEMENTS' THEN 20
				WHEN 'EXTENDS' THEN 21
				WHEN 'REFERENCES' THEN 90
				ELSE 50
			END ASC,
			source ASC,
			relType ASC,
			target ASC
		LIMIT $maxEdges
	`
	cursor, err := tx.Run(ctx, query, map[string]any{
		"projectId": projectID,
		"nodeIds":   nodeIDs,
		"relTypes":  knowledgeFactRelTypes,
		"maxEdges":  maxEdges,
	})
	if err != nil {
		return nil, fmt.Errorf("knowledge facts edge query failed: %w", err)
	}

	edges := make([]Edge, 0)
	for cursor.Next(ctx) {
		record := cursor.Record()
		source, _ := record.Get("source")
		target, _ := record.Get("target")
		relType, _ := record.Get("relType")
		props, _ := record.Get("properties")

		edge := Edge{
			Source: fmt.Sprintf("%v", source),
			Target: fmt.Sprintf("%v", target),
			Type:   fmt.Sprintf("%v", relType),
		}
		if propsMap, ok := props.(map[string]any); ok {
			edge.Properties = propsMap
		}
		edges = append(edges, edge)
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	return edges, nil
}
