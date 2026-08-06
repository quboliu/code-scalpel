// Command mcp runs a Model Context Protocol (MCP) server over stdio,
// exposing code knowledge graph analysis tools to AI agents.
//
// Usage:
//
//	code-scalpel-mcp
//
// Configuration via environment variables:
//
//	NEO4J_URI        - Neo4j connection URI (default: bolt://localhost:7687)
//	NEO4J_USERNAME   - Neo4j username (default: neo4j)
//	NEO4J_PASSWORD   - Neo4j password (required)
//	NEO4J_DATABASE   - Neo4j database name (default: neo4j)
package main

import (
	"context"
	"fmt"
	"log"
	"os"

	mcplib "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/readmodel"
	"github.com/quboliu/code-scalpel/backend/pkg/mcp"
)

func main() {
	os.Exit(run())
}

func run() int {
	cfg, err := config.Load()
	if err != nil {
		// If full config loading fails, try minimal Neo4j config from env
		cfg = &config.Config{
			Neo4j: config.Neo4jConfig{
				URI:      envOr("NEO4J_URI", "bolt://localhost:7687"),
				Username: envOr("NEO4J_USERNAME", "neo4j"),
				Password: envOr("NEO4J_PASSWORD", ""),
				Database: envOr("NEO4J_DATABASE", "neo4j"),
			},
		}
	}

	if cfg.Neo4j.Password == "" {
		fmt.Fprintln(os.Stderr, "NEO4J_PASSWORD is required")
		return 1
	}

	client, err := neo4jclient.NewClient(cfg.Neo4j)
	if err != nil {
		log.Printf("failed to connect to Neo4j: %v", err)
		return 1
	}
	defer func() {
		if err := client.Close(context.Background()); err != nil {
			log.Printf("failed to close Neo4j client: %v", err)
		}
	}()

	ctx := context.Background()
	if err := client.Ping(ctx); err != nil {
		log.Printf("Neo4j ping failed: %v", err)
		return 1
	}

	server := mcp.NewServer(readmodel.NewNeo4j(client))

	fmt.Fprintln(os.Stderr, "code-scalpel MCP server starting on stdio...")
	if err := server.Run(ctx, &mcplib.StdioTransport{}); err != nil {
		log.Printf("MCP server failed: %v", err)
		return 1
	}
	return 0
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
