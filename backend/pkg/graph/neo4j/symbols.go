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

// RelEdge 是符号间关系边（CALLS/RETURNS/IMPLEMENTS/EMBEDS/EXTENDS/OVERRIDES），端点为 ProjectSymbol.ID。
// 比 CallEdge 多一个 RelType——让"点击任一节点都有邻域可看"：叶子函数没有内部调用，
// 但仍可能 RETURNS 内部类型、IMPLEMENTS 接口、EMBEDS 类型；类型节点还可能 EXTENDS 父类/trait、
// 方法节点 OVERRIDES 父类方法。前端按 RelType 分色（对标设计图带标签连线）。
type RelEdge struct {
	SrcID   string
	DstID   string
	RelType string // CALLS / RETURNS / IMPLEMENTS / EMBEDS / EXTENDS / OVERRIDES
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
// IMPLEMENTS（实现接口）+ EMBEDS（内嵌类型）+ EXTENDS（类/接口/trait 继承）+ OVERRIDES（方法重写）。
// 两端都是有 file 的房间级符号（排除 stdlib/外部无 file 目标、排除 Field/Parameter/Result 等非房间节点）。
// 端点 = 符号 id，与 ReadProjectSymbols 对齐。
// 这是地图"多类关系邻域"的数据源（ADR 0023 关系层增强）：让点任何节点都有邻域，不止调用。
// EXTENDS/OVERRIDES 是 task 202606202145 补回的继承/重写类边（此前被白名单丢弃，导致 Java/Rust/C++
// 的类继承、方法重写在 native CodeGraph 完全不可见）；信噪比高的 REFERENCES/READS/WRITES/INSTANTIATES
// 暂不收（量大噪音高，详见该任务 03-design）。
func (c *Client) ReadProjectRelEdges(ctx context.Context, projectID string) ([]RelEdge, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			WHERE type(r) IN ['CALLS', 'RETURNS', 'IMPLEMENTS', 'EMBEDS', 'EXTENDS', 'OVERRIDES']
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

// ReadProjectMembership 取"成员 → 所属容器"映射（语言无关）：用统一 IR 的结构边
// (类/结构体/接口/枚举) -[:DEFINES|CONTAINS]-> 成员。供地图把方法聚到它的类/结构体里
// （文件内符号布局的容器聚合，03-design-symbol-layout）。非 Go 专属——Go/Java/Python/TS/C++/C
// 都产此边；Rust 当前无（实测 0）→ 调用方按 Kind 分组降级。
// 返回 member_id → container_id（一个成员多容器时取字典序最小，确定性）。
func (c *Client) ReadProjectMembership(ctx context.Context, projectID string) (map[string]string, error) {
	out, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (t:Entity {project_id: $projectId})-[r]->(m:Entity {project_id: $projectId})
			WHERE type(r) IN ['DEFINES', 'CONTAINS']
			  AND (t:Struct OR t:Class OR t:Interface OR t:Enum)
			  AND m.file IS NOT NULL AND m.file <> ''
			  AND NOT m:File AND NOT m:Field AND NOT m:Deleted
			  AND NOT m:Package AND NOT m:Module AND NOT m:Directory
			  AND NOT t:Deleted AND t.id <> m.id
			RETURN m.id AS member, t.id AS container
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		mem := map[string]string{}
		for cursor.Next(ctx) {
			r := cursor.Record()
			member, container := getRecordString(r, "member"), getRecordString(r, "container")
			if member == "" || container == "" {
				continue
			}
			// 多容器取字典序最小（确定性）。
			if cur, ok := mem[member]; !ok || container < cur {
				mem[member] = container
			}
		}
		return mem, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return out.(map[string]string), nil
}
