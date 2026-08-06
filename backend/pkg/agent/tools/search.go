package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// --- SearchEntitiesTool ---

type SearchEntitiesTool struct{ Search query.EntitySearchReader }

func (t *SearchEntitiesTool) Name() string { return "search_entities" }
func (t *SearchEntitiesTool) Description() string {
	return "按名字关键词模糊搜索代码实体（函数、结构体、接口等），用于查找目标实体的 ID"
}
func (t *SearchEntitiesTool) IsReadOnly() bool             { return true }
func (t *SearchEntitiesTool) IsConcurrencySafe() bool      { return true }
func (t *SearchEntitiesTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *SearchEntitiesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "keyword", Type: "string", Required: true, Description: "搜索关键词"},
		{Name: "kind", Type: "string", Required: false, Description: "实体类型过滤: Function/Struct/Interface/Method/Package"},
		{Name: "limit", Type: "integer", Required: false, Description: "返回数量，默认 20"},
	}
}

func (t *SearchEntitiesTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "keyword")
}

func (t *SearchEntitiesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Search == nil {
		return nil, fmt.Errorf("graph entity search reader not configured")
	}
	return t.Search.SearchEntities(ctx, getString(args, "project_id"), getString(args, "keyword"), getString(args, "kind"), getInt(args, "limit", 20))
}

// --- ExecuteCypherTool ---

type ExecuteCypherTool struct{ Raw query.RawReader }

func (t *ExecuteCypherTool) Name() string { return "execute_cypher" }
func (t *ExecuteCypherTool) Description() string {
	return "执行自定义只读 Cypher 查询。当预定义工具无法满足分析需求时使用。查询中可用 $projectId 引用当前项目 ID。禁止写操作（CREATE/DELETE/SET 等）"
}
func (t *ExecuteCypherTool) IsReadOnly() bool             { return true }
func (t *ExecuteCypherTool) IsConcurrencySafe() bool      { return true }
func (t *ExecuteCypherTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *ExecuteCypherTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "cypher", Type: "string", Required: true, Description: "Cypher 查询语句（只读）"},
		{Name: "max_rows", Type: "integer", Required: false, Description: "最大返回行数，默认 50，上限 200"},
	}
}

func (t *ExecuteCypherTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "cypher")
}

func (t *ExecuteCypherTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	maxRows := getInt(args, "max_rows", 50)
	if maxRows > 200 {
		maxRows = 200
	}
	return t.Raw.RawCypher(ctx, getString(args, "project_id"), getString(args, "cypher"), maxRows)
}
