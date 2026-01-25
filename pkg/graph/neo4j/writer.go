package neo4j

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// WriteIR writes the analysis result to Neo4j as a graph.
func (c *Client) WriteIR(ctx context.Context, projectID string, result *irv1.AnalysisResult) error {
	// Clear existing data for this project first
	if err := c.ClearProject(ctx, projectID); err != nil {
		return fmt.Errorf("failed to clear project: %w", err)
	}

	// Write nodes
	if err := c.WriteNodes(ctx, projectID, result); err != nil {
		return fmt.Errorf("failed to write nodes: %w", err)
	}

	// Write edges
	if err := c.WriteEdges(ctx, projectID, result); err != nil {
		return fmt.Errorf("failed to write edges: %w", err)
	}

	return nil
}

// ClearProject removes all existing graph data for a project.
func (c *Client) ClearProject(ctx context.Context, projectID string) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// Delete all nodes and relationships for this project
		query := `
			MATCH (n)
			WHERE n.project_id = $projectId
			DETACH DELETE n
		`
		_, err := tx.Run(ctx, query, map[string]any{
			"projectId": projectID,
		})
		return nil, err
	})
	return err
}

// WriteNodes creates nodes in Neo4j from the IR result.
func (c *Client) WriteNodes(ctx context.Context, projectID string, result *irv1.AnalysisResult) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		for _, node := range result.GetNodes() {
			// Determine label based on node type
			label := nodeTypeToLabel(node.GetType())

			// Build properties
			props := map[string]any{
				"id":             node.GetId(),
				"name":           node.GetName(),
				"qualified_name": node.GetQualifiedName(),
				"project_id":     projectID,
			}

			// Add location if available
			if loc := node.GetLocation(); loc != nil {
				props["file"] = loc.GetFilePath()
				props["start_line"] = loc.GetStartLine()
				props["end_line"] = loc.GetEndLine()
			}

			// Add custom properties
			for k, v := range node.GetProperties() {
				props[k] = v
			}

			// Create node with dynamic label
			query := fmt.Sprintf(`
				CREATE (n:%s $props)
			`, label)

			_, err := tx.Run(ctx, query, map[string]any{
				"props": props,
			})
			if err != nil {
				return nil, fmt.Errorf("failed to create node %s: %w", node.GetId(), err)
			}
		}
		return nil, nil
	})
	return err
}

// WriteEdges creates relationships in Neo4j from the IR result.
func (c *Client) WriteEdges(ctx context.Context, projectID string, result *irv1.AnalysisResult) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		for _, edge := range result.GetEdges() {
			// Determine relationship type
			relType := edgeTypeToRelType(edge.GetType())

			// Build edge properties
			props := make(map[string]any)
			for k, v := range edge.GetProperties() {
				props[k] = v
			}

			// Create relationship
			query := fmt.Sprintf(`
				MATCH (source {id: $sourceId, project_id: $projectId})
				MATCH (target {id: $targetId, project_id: $projectId})
				CREATE (source)-[r:%s $props]->(target)
			`, relType)

			_, err := tx.Run(ctx, query, map[string]any{
				"sourceId":  edge.GetSourceId(),
				"targetId":  edge.GetTargetId(),
				"projectId": projectID,
				"props":     props,
			})
			if err != nil {
				// Log but continue - some edges might reference external entities
				continue
			}
		}
		return nil, nil
	})
	return err
}

// nodeTypeToLabel converts a NodeType to a Neo4j label.
func nodeTypeToLabel(nodeType irv1.NodeType) string {
	switch nodeType {
	case irv1.NodeType_NODE_TYPE_PACKAGE:
		return "Package"
	case irv1.NodeType_NODE_TYPE_FILE:
		return "File"
	case irv1.NodeType_NODE_TYPE_CLASS:
		return "Class"
	case irv1.NodeType_NODE_TYPE_STRUCT:
		return "Struct"
	case irv1.NodeType_NODE_TYPE_INTERFACE:
		return "Interface"
	case irv1.NodeType_NODE_TYPE_FUNCTION:
		return "Function"
	case irv1.NodeType_NODE_TYPE_METHOD:
		return "Method"
	case irv1.NodeType_NODE_TYPE_VARIABLE:
		return "Variable"
	case irv1.NodeType_NODE_TYPE_CONSTANT:
		return "Constant"
	case irv1.NodeType_NODE_TYPE_ENUM:
		return "Enum"
	case irv1.NodeType_NODE_TYPE_TYPE_ALIAS:
		return "TypeAlias"
	case irv1.NodeType_NODE_TYPE_FIELD:
		return "Field"
	case irv1.NodeType_NODE_TYPE_PARAMETER:
		return "Parameter"
	default:
		return "Unknown"
	}
}

// edgeTypeToRelType converts an EdgeType to a Neo4j relationship type.
func edgeTypeToRelType(edgeType irv1.EdgeType) string {
	switch edgeType {
	case irv1.EdgeType_EDGE_TYPE_CONTAINS:
		return "CONTAINS"
	case irv1.EdgeType_EDGE_TYPE_DEFINES:
		return "DEFINES"
	case irv1.EdgeType_EDGE_TYPE_CALLS:
		return "CALLS"
	case irv1.EdgeType_EDGE_TYPE_IMPORTS:
		return "IMPORTS"
	case irv1.EdgeType_EDGE_TYPE_IMPLEMENTS:
		return "IMPLEMENTS"
	case irv1.EdgeType_EDGE_TYPE_EXTENDS:
		return "EXTENDS"
	case irv1.EdgeType_EDGE_TYPE_EMBEDS:
		return "EMBEDS"
	case irv1.EdgeType_EDGE_TYPE_REFERENCES:
		return "REFERENCES"
	case irv1.EdgeType_EDGE_TYPE_RETURNS:
		return "RETURNS"
	case irv1.EdgeType_EDGE_TYPE_ACCEPTS:
		return "ACCEPTS"
	case irv1.EdgeType_EDGE_TYPE_READS:
		return "READS"
	case irv1.EdgeType_EDGE_TYPE_WRITES:
		return "WRITES"
	case irv1.EdgeType_EDGE_TYPE_INSTANTIATES:
		return "INSTANTIATES"
	default:
		return "RELATED"
	}
}
