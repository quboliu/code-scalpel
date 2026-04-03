package tools

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// ============================================================
// GraphStatisticsTool — 图谱统计
// ============================================================

type GraphStatisticsTool struct {
	Client *neo4jclient.Client
}

func (t *GraphStatisticsTool) Name() string                 { return "graph_statistics" }
func (t *GraphStatisticsTool) Description() string          { return "Get knowledge graph statistics including node/edge counts by type, graph density, and average degree." }
func (t *GraphStatisticsTool) IsReadOnly() bool             { return true }
func (t *GraphStatisticsTool) IsConcurrencySafe() bool      { return true }
func (t *GraphStatisticsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GraphStatisticsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
	}
}

func (t *GraphStatisticsTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *GraphStatisticsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID := getString(args, "project_id")

	// Get node counts by type
	nodeResult, err := t.Client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		result, err := tx.Run(ctx,
			`MATCH (n {project_id: $pid})
			 RETURN labels(n)[0] AS label, count(n) AS cnt
			 ORDER BY cnt DESC`,
			map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		var stats []map[string]any
		for result.Next(ctx) {
			rec := result.Record()
			label, _ := rec.Get("label")
			cnt, _ := rec.Get("cnt")
			stats = append(stats, map[string]any{"type": label, "count": cnt})
		}
		return stats, nil
	})
	if err != nil {
		return nil, fmt.Errorf("node stats query failed: %w", err)
	}

	// Get edge counts by type
	edgeResult, err := t.Client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		result, err := tx.Run(ctx,
			`MATCH (a {project_id: $pid})-[r]->(b {project_id: $pid})
			 RETURN type(r) AS rel_type, count(r) AS cnt
			 ORDER BY cnt DESC`,
			map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		var stats []map[string]any
		for result.Next(ctx) {
			rec := result.Record()
			relType, _ := rec.Get("rel_type")
			cnt, _ := rec.Get("cnt")
			stats = append(stats, map[string]any{"type": relType, "count": cnt})
		}
		return stats, nil
	})
	if err != nil {
		return nil, fmt.Errorf("edge stats query failed: %w", err)
	}

	// Get totals
	totalResult, err := t.Client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		result, err := tx.Run(ctx,
			`MATCH (n {project_id: $pid})
			 OPTIONAL MATCH (n)-[r]->({project_id: $pid})
			 RETURN count(DISTINCT n) AS nodes, count(r) AS edges`,
			map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		if result.Next(ctx) {
			rec := result.Record()
			nodes, _ := rec.Get("nodes")
			edges, _ := rec.Get("edges")
			return map[string]any{"total_nodes": nodes, "total_edges": edges}, nil
		}
		return map[string]any{"total_nodes": 0, "total_edges": 0}, nil
	})
	if err != nil {
		return nil, err
	}

	totals := totalResult.(map[string]any)
	totalNodes := toInt(totals["total_nodes"])
	totalEdges := toInt(totals["total_edges"])

	density := 0.0
	avgDegree := 0.0
	if totalNodes > 1 {
		density = float64(totalEdges) / float64(totalNodes*(totalNodes-1))
		avgDegree = float64(totalEdges*2) / float64(totalNodes)
	}

	return map[string]any{
		"total_nodes":    totalNodes,
		"total_edges":    totalEdges,
		"density":        fmt.Sprintf("%.6f", density),
		"avg_degree":     fmt.Sprintf("%.2f", avgDegree),
		"nodes_by_type":  nodeResult,
		"edges_by_type":  edgeResult,
	}, nil
}

// ============================================================
// FindAllPathsTool — 两实体间所有路径
// ============================================================

type FindAllPathsTool struct {
	Client *neo4jclient.Client
}

func (t *FindAllPathsTool) Name() string                 { return "find_all_paths" }
func (t *FindAllPathsTool) Description() string          { return "Find all call paths between two code entities (not just shortest). Useful for complete impact analysis." }
func (t *FindAllPathsTool) IsReadOnly() bool             { return true }
func (t *FindAllPathsTool) IsConcurrencySafe() bool      { return true }
func (t *FindAllPathsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *FindAllPathsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "from_id", Type: "string", Required: true, Description: "Source entity ID or qualified name"},
		{Name: "to_id", Type: "string", Required: true, Description: "Target entity ID or qualified name"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "Maximum path length (default 6)"},
		{Name: "limit", Type: "integer", Required: false, Description: "Maximum paths to return (default 10)"},
	}
}

func (t *FindAllPathsTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	if err := requireString(args, "from_id"); err != nil {
		return err
	}
	return requireString(args, "to_id")
}

func (t *FindAllPathsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID := getString(args, "project_id")
	fromID := getString(args, "from_id")
	toID := getString(args, "to_id")
	maxDepth := getInt(args, "max_depth", 6)
	limit := getInt(args, "limit", 10)

	if maxDepth > 10 {
		maxDepth = 10
	}
	if limit > 50 {
		limit = 50
	}

	result, err := t.Client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		query := fmt.Sprintf(
			`MATCH (from {project_id: $pid}), (to {project_id: $pid})
			 WHERE (from.id = $from OR from.qualified_name = $from)
			   AND (to.id = $to OR to.qualified_name = $to)
			 MATCH path = (from)-[*1..%d]->(to)
			 RETURN [n IN nodes(path) | {id: n.id, name: n.name, type: labels(n)[0], qualified_name: n.qualified_name}] AS nodes,
			        [r IN relationships(path) | type(r)] AS edge_types,
			        length(path) AS depth
			 ORDER BY depth ASC
			 LIMIT $limit`, maxDepth)

		rec, err := tx.Run(ctx, query, map[string]any{
			"pid": projectID, "from": fromID, "to": toID, "limit": int64(limit),
		})
		if err != nil {
			return nil, err
		}

		var paths []map[string]any
		for rec.Next(ctx) {
			r := rec.Record()
			nodes, _ := r.Get("nodes")
			edgeTypes, _ := r.Get("edge_types")
			depth, _ := r.Get("depth")
			paths = append(paths, map[string]any{
				"nodes":      nodes,
				"edge_types": edgeTypes,
				"depth":      depth,
			})
		}
		return paths, nil
	})
	if err != nil {
		return nil, fmt.Errorf("path query failed: %w", err)
	}

	paths, _ := result.([]map[string]any)
	return map[string]any{
		"from":       fromID,
		"to":         toID,
		"paths":      paths,
		"path_count": len(paths),
		"max_depth":  maxDepth,
	}, nil
}

func toInt(v any) int {
	switch n := v.(type) {
	case int64:
		return int(n)
	case float64:
		return int(n)
	case int:
		return n
	default:
		return 0
	}
}
