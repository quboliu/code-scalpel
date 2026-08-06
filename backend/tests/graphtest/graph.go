package graphtest

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"testing"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// 图谱层断言：对已写入 Neo4j 的分析产物做查询断言。
// 通用化自 tests/e2e/v1.1_mvp_gate 的内嵌查询，使各语言 contract 哨兵与 MVP gate 共用一套底座。
// 这些函数需要真实 Neo4j（integration 层），不在 unit 跑。

// identifier 限定可拼入 Cypher 的 label / 关系类型必须是安全标识符（Cypher 无法参数化结构名）。
var identifier = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

type readTransactor interface {
	ExecuteRead(ctx context.Context, work func(tx neo4jdriver.ManagedTransaction) (any, error)) (any, error)
}

func mustIdent(kind, v string) string {
	if !identifier.MatchString(v) {
		panic(fmt.Sprintf("graphtest: unsafe %s %q (must match %s)", kind, v, identifier.String()))
	}
	return v
}

// CountNodesByLabel 返回某项目下带 :Entity:<label> 标签的节点数。
func CountNodesByLabel(ctx context.Context, client readTransactor, projectID, label string) (int64, error) {
	cypher := fmt.Sprintf(`MATCH (n:Entity:%s) WHERE n.project_id = $pid RETURN count(n) AS c`, mustIdent("label", label))
	return scalarInt64(ctx, client, cypher, map[string]any{"pid": projectID})
}

// CountEdgesByType 返回某项目下某关系类型的边数（两端均属该项目）。
func CountEdgesByType(ctx context.Context, client readTransactor, projectID, relType string) (int64, error) {
	cypher := fmt.Sprintf(
		`MATCH (a:Entity {project_id: $pid})-[r:%s]->(b:Entity {project_id: $pid}) RETURN count(r) AS c`,
		mustIdent("relType", relType),
	)
	return scalarInt64(ctx, client, cypher, map[string]any{"pid": projectID})
}

// DistinctRelationTypes 返回某项目图谱中实际出现的去重关系类型。
func DistinctRelationTypes(ctx context.Context, client readTransactor, projectID string) ([]string, error) {
	res, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cur, err := tx.Run(ctx,
			`MATCH (a:Entity {project_id: $pid})-[r]->(b:Entity {project_id: $pid}) RETURN DISTINCT type(r) AS t`,
			map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		out := []string{}
		for cur.Next(ctx) {
			raw, _ := cur.Record().Get("t")
			out = append(out, fmt.Sprintf("%v", raw))
		}
		return out, cur.Err()
	})
	if err != nil {
		return nil, err
	}
	out := res.([]string)
	sort.Strings(out)
	return out, nil
}

// AssertRelationsCanonical 断言图谱中出现的所有关系类型都属于 canonical 集合（无野生关系名）。
func AssertRelationsCanonical(t testing.TB, ctx context.Context, client readTransactor, projectID string) {
	t.Helper()
	rels, err := DistinctRelationTypes(ctx, client, projectID)
	if err != nil {
		t.Fatalf("query relation types: %v", err)
	}
	canon := CanonicalRelationTypes()
	var bad []string
	for _, r := range rels {
		if _, ok := canon[r]; !ok {
			bad = append(bad, r)
		}
	}
	if len(bad) > 0 {
		t.Fatalf("non-canonical relation types found in graph for project %s: %v", projectID, bad)
	}
}

// AssertNodeCountAtLeast 断言某 label 节点数达到下界（counts 烟测）。
func AssertNodeCountAtLeast(t testing.TB, ctx context.Context, client readTransactor, projectID, label string, min int64) {
	t.Helper()
	got, err := CountNodesByLabel(ctx, client, projectID, label)
	if err != nil {
		t.Fatalf("count %s nodes: %v", label, err)
	}
	if got < min {
		t.Fatalf("node count smoke check failed: :%s for project %s = %d, want >= %d", label, projectID, got, min)
	}
}

// AssertEdgeCountAtLeast 断言某关系类型边数达到下界（counts 烟测）。
func AssertEdgeCountAtLeast(t testing.TB, ctx context.Context, client readTransactor, projectID, relType string, min int64) {
	t.Helper()
	got, err := CountEdgesByType(ctx, client, projectID, relType)
	if err != nil {
		t.Fatalf("count %s edges: %v", relType, err)
	}
	if got < min {
		t.Fatalf("edge count smoke check failed: :%s for project %s = %d, want >= %d", relType, projectID, got, min)
	}
}

func scalarInt64(ctx context.Context, client readTransactor, cypher string, params map[string]any) (int64, error) {
	res, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cur, err := tx.Run(ctx, cypher, params)
		if err != nil {
			return nil, err
		}
		rec, err := cur.Single(ctx)
		if err != nil {
			return nil, err
		}
		raw, _ := rec.Get("c")
		return toInt64(raw), nil
	})
	if err != nil {
		return 0, err
	}
	return res.(int64), nil
}

func toInt64(v any) int64 {
	switch n := v.(type) {
	case int64:
		return n
	case int:
		return int64(n)
	case int32:
		return int64(n)
	case float64:
		return int64(n)
	case float32:
		return int64(n)
	default:
		return 0
	}
}
