// Package neo4j provides Neo4j graph database client.
package neo4j

import (
	"context"
	"fmt"
	"log/slog"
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
