package neo4j

import (
	"context"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// ProjectSymbol 是文件内的一个顶层声明（函数/方法/类型/常量/变量等），用于地图 z3 楼内房间
// （ADR 0023 布局深化 / A1）。读时从原图（非固化布局）取，按 file 归属到楼、按 LOC 摆房间。
type ProjectSymbol struct {
	File      string
	Kind      string // 类型标签：Function/Method/Struct/Interface/...
	Name      string
	StartLine int
	EndLine   int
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
			RETURN n.file AS file,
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
