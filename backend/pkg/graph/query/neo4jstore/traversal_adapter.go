package neo4jstore

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// TraversalAdapter satisfies query.TraversalReader against Neo4j. It is the single
// author of the path-finding Cypher (moved here out of the agent tools' raw
// ExecuteRead — slice S-2). Variable-length path bounds (`*1..N`) cannot be a Cypher
// parameter, so maxDepth is clamped tightly and interpolated here, contained to this
// one adapter rather than scattered across callers; every other value is a bound param.
type TraversalAdapter struct {
	client *neo4jclient.Client
}

func NewTraversalAdapter(client *neo4jclient.Client) *TraversalAdapter {
	return &TraversalAdapter{client: client}
}

var _ query.TraversalReader = (*TraversalAdapter)(nil)

const (
	maxPathDepthCeiling = 10
	maxPathLimitCeiling = 50
)

func (a *TraversalAdapter) FindAllPaths(ctx context.Context, projectID, from, to string, maxDepth, limit int) ([]query.GraphPath, error) {
	if maxDepth <= 0 {
		maxDepth = 6
	}
	if maxDepth > maxPathDepthCeiling {
		maxDepth = maxPathDepthCeiling
	}
	if limit <= 0 {
		limit = 10
	}
	if limit > maxPathLimitCeiling {
		limit = maxPathLimitCeiling
	}

	result, err := a.client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		// maxDepth is a clamped int (1..10) interpolated into the var-length bound,
		// which Cypher cannot parameterize; project_id/from/to/limit are bound params.
		cypher := fmt.Sprintf(
			`MATCH (from {project_id: $pid}), (to {project_id: $pid})
			 WHERE (from.id = $from OR from.qualified_name = $from)
			   AND (to.id = $to OR to.qualified_name = $to)
			 MATCH path = (from)-[*1..%d]->(to)
			 RETURN [n IN nodes(path) | {id: n.id, element_id: elementId(n), name: n.name, type: `+nodeKindExpr+`, qualified_name: n.qualified_name}] AS nodes,
			        [r IN relationships(path) | type(r)] AS edge_types,
			        length(path) AS depth
			 ORDER BY depth ASC
			 LIMIT $limit`, maxDepth)
		rec, err := tx.Run(ctx, cypher, map[string]any{
			"pid": projectID, "from": from, "to": to, "limit": int64(limit),
		})
		if err != nil {
			return nil, err
		}
		var paths []query.GraphPath
		for rec.Next(ctx) {
			r := rec.Record()
			rawNodes, _ := r.Get("nodes")
			rawEdges, _ := r.Get("edge_types")
			depth, _ := r.Get("depth")
			paths = append(paths, query.GraphPath{
				Nodes:     decodePathNodes(rawNodes),
				EdgeTypes: decodeStringList(rawEdges),
				Depth:     toInt(depth),
			})
		}
		return paths, rec.Err()
	})
	if err != nil {
		return nil, fmt.Errorf("path query failed: %w", err)
	}
	paths, _ := result.([]query.GraphPath)
	return paths, nil
}

func decodePathNodes(v any) []query.PathNode {
	list, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]query.PathNode, 0, len(list))
	for _, item := range list {
		m, ok := item.(map[string]any)
		if !ok {
			continue
		}
		out = append(out, query.PathNode{
			ID:            asString(m["id"]),
			ElementID:     asString(m["element_id"]),
			Name:          asString(m["name"]),
			Type:          asString(m["type"]),
			QualifiedName: asString(m["qualified_name"]),
		})
	}
	return out
}

func decodeStringList(v any) []string {
	list, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(list))
	for _, item := range list {
		out = append(out, asString(item))
	}
	return out
}

func asString(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	if v == nil {
		return ""
	}
	return fmt.Sprintf("%v", v)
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
