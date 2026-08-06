package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ListPackagesTool struct{ Navigation query.NavigationReader }

func (t *ListPackagesTool) Name() string { return "list_packages" }
func (t *ListPackagesTool) Description() string {
	return "获取项目中所有包的列表，包含文件数、类型数、函数数统计"
}
func (t *ListPackagesTool) IsReadOnly() bool             { return true }
func (t *ListPackagesTool) IsConcurrencySafe() bool      { return true }
func (t *ListPackagesTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *ListPackagesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "filter", Type: "string", Required: false, Description: "包名关键词过滤"},
	}
}

func (t *ListPackagesTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *ListPackagesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Navigation == nil {
		return nil, fmt.Errorf("graph navigation reader not configured")
	}
	return t.Navigation.ListPackages(ctx, getString(args, "project_id"), getString(args, "filter"))
}
