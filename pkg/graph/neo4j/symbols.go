package neo4j

import (
	"context"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// ProjectSymbol 是文件内的一个顶层声明（函数/方法/类型/常量/变量等），用于地图 z3 楼内房间
// （ADR 0023 布局深化 / A1）。读时从原图（非固化布局）取，按 file 归属到楼、按 LOC 摆房间。
type ProjectSymbol struct {
	ID        string // 稳定符号 id（房间键 + 调用边端点键）
	File      string
	Kind      string // 类型标签：Function/Method/Struct/Interface/...
	Name      string
	StartLine int
	EndLine   int
}

// CallEdge 是符号间调用边（CALLS），端点为 ProjectSymbol.ID（房间级调用链路）。
type CallEdge struct {
	SrcID string
	DstID string
}

// RelEdge 是符号间关系边（CALLS/RETURNS/IMPLEMENTS/EMBEDS），端点为 ProjectSymbol.ID。
// 比 CallEdge 多一个 RelType——让"点击任一节点都有邻域可看"：叶子函数没有内部调用，
// 但仍可能 RETURNS 内部类型、IMPLEMENTS 接口、EMBEDS 类型。前端按 RelType 分色（对标设计图带标签连线）。
type RelEdge struct {
	SrcID   string
	DstID   string
	RelType string // CALLS / RETURNS / IMPLEMENTS / EMBEDS
}

// ReadProjectSymbols 取项目所有"房间级"符号：有 file + start_line 的顶层声明，排除
// File/Field（结构成员，过细）/Package/Module/Directory/Deleted。类型由 label 承载（非 kind 属性）。
func (c *Client) ReadProjectSymbols(ctx context.Context, projectID string) ([]ProjectSymbol, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE n.file IS NOT NULL AND n.file <> ''
			  AND NOT n:File AND NOT n:Field AND NOT n:Deleted
			  AND NOT n:Package AND NOT n:Module AND NOT n:Directory
			  AND n.start_line IS NOT NULL
			RETURN n.id AS id,
			       n.file AS file,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted'][0] AS kind,
			       n.name AS name,
			       n.start_line AS start_line,
			       coalesce(n.end_line, n.start_line) AS end_line
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		syms := make([]ProjectSymbol, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			file := getRecordString(r, "file")
			if file == "" {
				continue
			}
			syms = append(syms, ProjectSymbol{
				ID:        getRecordString(r, "id"),
				File:      file,
				Kind:      getRecordString(r, "kind"),
				Name:      getRecordString(r, "name"),
				StartLine: int(getRecordInt64(r, "start_line")),
				EndLine:   int(getRecordInt64(r, "end_line")),
			})
		}
		return syms, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return out.([]ProjectSymbol), nil
}

// ReadProjectCallEdges 取项目内部"房间级"调用边（CALLS）：两端都是有 file 的函数/方法
// （排除调用 stdlib/外部无 file 目标）。端点 = 符号 id，与 ReadProjectSymbols 对齐。
func (c *Client) ReadProjectCallEdges(ctx context.Context, projectID string) ([]CallEdge, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[:CALLS]->(b:Entity {project_id: $projectId})
			WHERE (a:Function OR a:Method) AND (b:Function OR b:Method)
			  AND a.file IS NOT NULL AND a.file <> '' AND b.file IS NOT NULL AND b.file <> ''
			  AND NOT a:Deleted AND NOT b:Deleted AND a.id <> b.id
			RETURN DISTINCT a.id AS src, b.id AS dst
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		edges := make([]CallEdge, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			src, dst := getRecordString(r, "src"), getRecordString(r, "dst")
			if src == "" || dst == "" {
				continue
			}
			edges = append(edges, CallEdge{SrcID: src, DstID: dst})
		}
		return edges, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return out.([]CallEdge), nil
}

// ReadProjectRelEdges 取项目内部"房间级"关系边：CALLS（调用）+ RETURNS（返回内部类型）+
// IMPLEMENTS（实现接口）+ EMBEDS（内嵌类型）。两端都是有 file 的房间级符号（排除 stdlib/外部无 file
// 目标、排除 Field/Parameter/Result 等非房间节点）。端点 = 符号 id，与 ReadProjectSymbols 对齐。
// 这是地图"多类关系邻域"的数据源（ADR 0023 关系层增强）：让点任何节点都有邻域，不止调用。
func (c *Client) ReadProjectRelEdges(ctx context.Context, projectID string) ([]RelEdge, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			WHERE type(r) IN ['CALLS', 'RETURNS', 'IMPLEMENTS', 'EMBEDS']
			  AND a.file IS NOT NULL AND a.file <> '' AND b.file IS NOT NULL AND b.file <> ''
			  AND NOT a:File AND NOT b:File AND NOT a:Field AND NOT b:Field
			  AND NOT a:Parameter AND NOT b:Parameter AND NOT a:Result AND NOT b:Result
			  AND NOT a:Deleted AND NOT b:Deleted AND a.id <> b.id
			RETURN DISTINCT a.id AS src, b.id AS dst, type(r) AS rel
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		edges := make([]RelEdge, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			src, dst := getRecordString(r, "src"), getRecordString(r, "dst")
			rel := getRecordString(r, "rel")
			if src == "" || dst == "" || rel == "" {
				continue
			}
			edges = append(edges, RelEdge{SrcID: src, DstID: dst, RelType: rel})
		}
		return edges, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return out.([]RelEdge), nil
}
