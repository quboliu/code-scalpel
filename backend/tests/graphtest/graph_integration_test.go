//go:build integration

package graphtest

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"
	"github.com/stretchr/testify/require"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// TestGraphLayer_Integration 验证 graph.go 的图谱层查询/断言在真实 Neo4j 上工作。
// 只需 Neo4j 依赖（不需 API server），属隔离依赖栈即可运行（与 canary 同级）。
func TestGraphLayer_Integration(t *testing.T) {
	testutil.RequireTestStack(t)

	cfg := config.Neo4jConfig{
		URI:      testutil.Env("TEST_NEO4J_URI", "bolt://localhost:17687"),
		Username: testutil.Env("TEST_NEO4J_USERNAME", "neo4j"),
		Password: testutil.Env("TEST_NEO4J_PASSWORD", "Admin123456!"),
		Database: testutil.Env("TEST_NEO4J_DATABASE", "neo4j"),
	}
	client, err := neo4jclient.NewClient(cfg)
	if err != nil {
		t.Fatalf("neo4j connect failed (fail-closed): %v", err)
	}
	defer client.Close(context.Background())

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := client.Ping(ctx); err != nil {
		t.Fatalf("neo4j ping failed (fail-closed): %v", err)
	}

	pid := fmt.Sprintf("gt-%d", time.Now().UnixNano())
	defer cleanupProject(client, pid)

	// 写一个最小图谱：两个 Function 节点 + 一条 CALLS 边（带 :Entity 与 project_id，匹配生产写图约定）。
	if _, err := client.ExecuteWrite(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			CREATE (a:Entity:Function {id: $aid, name: 'main', project_id: $pid})
			CREATE (b:Entity:Function {id: $bid, name: 'helper', project_id: $pid})
			CREATE (a)-[:CALLS]->(b)
		`, map[string]any{"aid": pid + ":main", "bid": pid + ":helper", "pid": pid})
		return nil, err
	}); err != nil {
		t.Fatalf("seed graph: %v", err)
	}

	t.Run("SemanticTypesInStatisticsAndPaths", func(t *testing.T) {
		stats, err := neo4jstore.NewInsightAdapter(client).GraphStatistics(ctx, pid)
		require.NoError(t, err)
		require.Equal(t, 2, stats.TotalNodes)
		require.Equal(t, 1, stats.TotalEdges)
		require.Len(t, stats.NodesByType, 1)
		require.Equal(t, "Function", stats.NodesByType[0].Type)
		require.Equal(t, 2, stats.NodesByType[0].Count)

		paths, err := neo4jstore.NewTraversalAdapter(client).FindAllPaths(ctx, pid, pid+":main", pid+":helper", 1, 1)
		require.NoError(t, err)
		require.Len(t, paths, 1)
		require.Len(t, paths[0].Nodes, 2)
		for _, node := range paths[0].Nodes {
			require.Equal(t, "Function", node.Type)
		}
		summaries, err := client.GetCatalogSummaries(ctx, []string{pid, pid + "-empty"})
		require.NoError(t, err)
		require.Equal(t, []neo4jclient.CatalogTypeCount{{Type: "Function", Count: 2}}, summaries[pid])
		require.Empty(t, summaries[pid+"-empty"])
	})

	t.Run("CountNodesByLabel", func(t *testing.T) {
		AssertNodeCountAtLeast(t, ctx, client, pid, "Function", 2)
	})
	t.Run("CountEdgesByType", func(t *testing.T) {
		AssertEdgeCountAtLeast(t, ctx, client, pid, "CALLS", 1)
	})
	t.Run("DistinctRelationTypes", func(t *testing.T) {
		rels, err := DistinctRelationTypes(ctx, client, pid)
		if err != nil {
			t.Fatalf("distinct rel types: %v", err)
		}
		if len(rels) != 1 || rels[0] != "CALLS" {
			t.Fatalf("relation types = %v, want [CALLS]", rels)
		}
	})
	t.Run("RelationsCanonical", func(t *testing.T) {
		// CALLS 在 canonical 集合内，应通过。
		AssertRelationsCanonical(t, ctx, client, pid)
	})
}

type writeTransactor interface {
	ExecuteWrite(ctx context.Context, work func(tx neo4jdriver.ManagedTransaction) (any, error)) (any, error)
}

func cleanupProject(client writeTransactor, pid string) {
	_, _ = client.ExecuteWrite(context.Background(), func(tx neo4jdriver.ManagedTransaction) (any, error) {
		_, err := tx.Run(context.Background(),
			`MATCH (n:Entity {project_id: $pid}) DETACH DELETE n`, map[string]any{"pid": pid})
		return nil, err
	})
}
