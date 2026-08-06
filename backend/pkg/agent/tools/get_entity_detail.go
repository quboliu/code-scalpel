package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type GetEntityDetailTool struct{ Navigation query.NavigationReader }

func (t *GetEntityDetailTool) Name() string { return "get_entity_detail" }
func (t *GetEntityDetailTool) Description() string {
	return "获取指定代码实体的完整详情，包括方法列表、字段、实现的接口、调用关系"
}
func (t *GetEntityDetailTool) IsReadOnly() bool             { return true }
func (t *GetEntityDetailTool) IsConcurrencySafe() bool      { return true }
func (t *GetEntityDetailTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetEntityDetailTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "entity_id", Type: "string", Required: true, Description: "实体 ID 或 qualified_name"},
	}
}

func (t *GetEntityDetailTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "entity_id")
}

func (t *GetEntityDetailTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Navigation == nil {
		return nil, fmt.Errorf("graph navigation reader not configured")
	}
	return t.Navigation.EntityDetail(ctx, getString(args, "project_id"), getString(args, "entity_id"))
}
