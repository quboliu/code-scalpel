//go:build integration

package neo4j

import (
	"context"
	"strconv"
	"testing"
	"time"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// TestClearProjectHighDegreeE2E verifies ClearProject clears a project whose
// graph contains a high-degree hub node without exceeding Neo4j's transaction
// memory limit. A single hub with many incident edges is exactly the case where
// the old per-node DETACH DELETE (1000 nodes/batch) could delete far more than
// 1000 relationships in one transaction. The edges-first batched delete must
// keep each transaction bounded and leave the project empty.
func TestClearProjectHighDegreeE2E(t *testing.T) {
	client := newLocalNeo4jClientOrSkip(t)
	defer client.Close(context.Background())

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	if err := client.EnsureIndexes(ctx); err != nil {
		t.Fatalf("ensure indexes: %v", err)
	}

	projectID := "clearproject-highdegree-e2e-" + strconv.FormatInt(time.Now().UnixNano(), 10)
	defer client.ClearProject(context.Background(), projectID, nil)

	const leafCount = 20000 // > bulkMutationBatchSize so the delete loop iterates

	// Build a hub node + leafCount leaves + leafCount edges from hub to leaves.
	_, err := client.ExecuteWrite(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			CREATE (hub:Entity {project_id: $pid, id: 'hub', name: 'hub'})
			WITH hub
			UNWIND range(1, $n) AS i
			CREATE (leaf:Entity {project_id: $pid, id: 'leaf-' + toString(i), name: 'leaf'})
			CREATE (hub)-[:CONTAINS {project_id: $pid}]->(leaf)
		`, map[string]any{"pid": projectID, "n": leafCount})
		return nil, err
	})
	if err != nil {
		t.Fatalf("seed high-degree graph: %v", err)
	}

	nodes, err := client.countProjectNodes(ctx, projectID)
	if err != nil {
		t.Fatalf("count nodes before clear: %v", err)
	}
	if nodes != leafCount+1 {
		t.Fatalf("expected %d nodes before clear, got %d", leafCount+1, nodes)
	}
	edges := countProjectEdges(ctx, t, client, projectID)
	if edges != leafCount {
		t.Fatalf("expected %d edges before clear, got %d", leafCount, edges)
	}
	t.Logf("seeded high-degree graph: nodes=%d edges=%d (hub out-degree=%d)", nodes, edges, leafCount)

	if err := client.ClearProject(ctx, projectID, nil); err != nil {
		t.Fatalf("ClearProject failed (OOM regression?): %v", err)
	}

	nodesAfter, err := client.countProjectNodes(ctx, projectID)
	if err != nil {
		t.Fatalf("count nodes after clear: %v", err)
	}
	edgesAfter := countProjectEdges(ctx, t, client, projectID)
	if nodesAfter != 0 || edgesAfter != 0 {
		t.Fatalf("ClearProject left residue: nodes=%d edges=%d", nodesAfter, edgesAfter)
	}
	t.Logf("ClearProject cleared high-degree project cleanly: nodes=0 edges=0")
}

func countProjectEdges(ctx context.Context, t *testing.T, client *Client, projectID string) int {
	t.Helper()
	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $pid})-[r]->()
			RETURN count(r) AS c
		`, map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		rec, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		v, _ := rec.Get("c")
		return v, nil
	})
	if err != nil {
		t.Fatalf("count edges: %v", err)
	}
	switch v := result.(type) {
	case int64:
		return int(v)
	case int:
		return v
	default:
		t.Fatalf("unexpected edge count type %T", result)
		return 0
	}
}
