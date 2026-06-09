package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// graph_advanced tools depend on the pkg/graph/query seams (not a raw Neo4j client),
// so their Cypher lives in the single neo4jstore author and they are unit-testable
// with in-memory fakes — task 202606081408-graph-query-snapshot-module slice S-2.
// (Previously these did raw ExecuteRead + hand-written / interpolated MATCH.)

// ============================================================
// GraphStatisticsTool — 图谱统计
// ============================================================

type GraphStatisticsTool struct {
	Insights query.InsightReader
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

	stats, err := t.Insights.GraphStatistics(ctx, projectID)
	if err != nil {
		return nil, err
	}

	// Derived metrics + output shaping stay in the tool (presentation); the query
	// (counts) lives behind the seam.
	density := 0.0
	avgDegree := 0.0
	if stats.TotalNodes > 1 {
		density = float64(stats.TotalEdges) / float64(stats.TotalNodes*(stats.TotalNodes-1))
		avgDegree = float64(stats.TotalEdges*2) / float64(stats.TotalNodes)
	}

	return map[string]any{
		"total_nodes":   stats.TotalNodes,
		"total_edges":   stats.TotalEdges,
		"density":       fmt.Sprintf("%.6f", density),
		"avg_degree":    fmt.Sprintf("%.2f", avgDegree),
		"nodes_by_type": typeCountsToMaps(stats.NodesByType),
		"edges_by_type": typeCountsToMaps(stats.EdgesByType),
	}, nil
}

func typeCountsToMaps(tcs []query.TypeCount) []map[string]any {
	out := make([]map[string]any, 0, len(tcs))
	for _, tc := range tcs {
		out = append(out, map[string]any{"type": tc.Type, "count": tc.Count})
	}
	return out
}

// ============================================================
// FindAllPathsTool — 两实体间所有路径
// ============================================================

type FindAllPathsTool struct {
	Traversal query.TraversalReader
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

	paths, err := t.Traversal.FindAllPaths(ctx, projectID, fromID, toID, maxDepth, limit)
	if err != nil {
		return nil, fmt.Errorf("path query failed: %w", err)
	}

	out := make([]map[string]any, 0, len(paths))
	for _, p := range paths {
		out = append(out, map[string]any{
			"nodes":      pathNodesToMaps(p.Nodes),
			"edge_types": p.EdgeTypes,
			"depth":      p.Depth,
		})
	}
	return map[string]any{
		"from":       fromID,
		"to":         toID,
		"paths":      out,
		"path_count": len(out),
	}, nil
}

func pathNodesToMaps(nodes []query.PathNode) []map[string]any {
	out := make([]map[string]any, 0, len(nodes))
	for _, n := range nodes {
		out = append(out, map[string]any{
			"id":             n.ID,
			"name":           n.Name,
			"type":           n.Type,
			"qualified_name": n.QualifiedName,
		})
	}
	return out
}
