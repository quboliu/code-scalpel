package neo4jstore

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CFGAdapter satisfies query.CFGReader against Neo4j. Both project_id and
// function_id are BOUND parameters ($pid / $funcId) — this adapter is the fix for
// the former fmt.Sprintf-into-Cypher (with hand-rolled quote escaping) in the HTTP
// service. Slice S-3.
type CFGAdapter struct {
	client *neo4jclient.Client
}

func NewCFGAdapter(client *neo4jclient.Client) *CFGAdapter {
	return &CFGAdapter{client: client}
}

var _ query.CFGReader = (*CFGAdapter)(nil)

func (a *CFGAdapter) FunctionCFG(ctx context.Context, projectID, functionID string) (query.CFGData, error) {
	var data query.CFGData

	blocksAny, err := a.client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		res, err := tx.Run(ctx,
			`MATCH (bb:BasicBlock:Entity {project_id: $pid, function_id: $funcId})
			 RETURN bb.id AS id, bb.name AS name, bb.comment AS comment,
			        bb.is_entry AS is_entry, bb.is_exit AS is_exit, bb.complexity AS complexity
			 ORDER BY bb.name`,
			map[string]any{"pid": projectID, "funcId": functionID})
		if err != nil {
			return nil, err
		}
		var blocks []query.CFGBlockRow
		for res.Next(ctx) {
			rec := res.Record()
			id, _ := rec.Get("id")
			name, _ := rec.Get("name")
			comment, _ := rec.Get("comment")
			isEntry, _ := rec.Get("is_entry")
			isExit, _ := rec.Get("is_exit")
			cplx, _ := rec.Get("complexity")
			blocks = append(blocks, query.CFGBlockRow{
				ID:         asString(id),
				Name:       asString(name),
				Comment:    asString(comment),
				IsEntry:    asBool(isEntry),
				IsExit:     asBool(isExit),
				Complexity: toInt(cplx),
			})
		}
		return blocks, nil
	})
	if err != nil {
		return data, fmt.Errorf("failed to query CFG blocks: %w", err)
	}
	data.Blocks, _ = blocksAny.([]query.CFGBlockRow)

	edgesAny, err := a.client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		res, err := tx.Run(ctx,
			`MATCH (from:BasicBlock:Entity {project_id: $pid, function_id: $funcId})
			       -[r]->(to:BasicBlock:Entity {project_id: $pid, function_id: $funcId})
			 WHERE type(r) IN ['CFG_NEXT', 'CFG_TRUE', 'CFG_FALSE']
			 RETURN from.id AS source, to.id AS target, type(r) AS rel_type`,
			map[string]any{"pid": projectID, "funcId": functionID})
		if err != nil {
			return nil, err
		}
		var edges []query.CFGEdgeRow
		for res.Next(ctx) {
			rec := res.Record()
			source, _ := rec.Get("source")
			target, _ := rec.Get("target")
			relType, _ := rec.Get("rel_type")
			edges = append(edges, query.CFGEdgeRow{
				Source:  asString(source),
				Target:  asString(target),
				RelType: asString(relType),
			})
		}
		return edges, nil
	})
	if err != nil {
		return data, fmt.Errorf("failed to query CFG edges: %w", err)
	}
	data.Edges, _ = edgesAny.([]query.CFGEdgeRow)

	return data, nil
}

// asBool decodes a graph property that may arrive as a native bool or a "true"
// string (storage has historically used both).
func asBool(v any) bool {
	switch b := v.(type) {
	case bool:
		return b
	case string:
		return b == "true"
	default:
		return false
	}
}
