package tools

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

type ListPackageContentsTool struct{ Client *neo4jclient.Client }

func (t *ListPackageContentsTool) Name() string { return "list_package_contents" }
func (t *ListPackageContentsTool) Description() string {
	return "列出指定包内的所有声明（函数、结构体、接口等），可按类型过滤"
}
func (t *ListPackageContentsTool) IsReadOnly() bool             { return true }
func (t *ListPackageContentsTool) IsConcurrencySafe() bool      { return true }
func (t *ListPackageContentsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *ListPackageContentsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "package", Type: "string", Required: true, Description: "包路径"},
		{Name: "kind", Type: "string", Required: false, Description: "过滤类型: Function/Struct/Interface/Method"},
	}
}

func (t *ListPackageContentsTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "package")
}

func (t *ListPackageContentsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	return t.Client.ListPackageContents(ctx, getString(args, "project_id"), getString(args, "package"), getString(args, "kind"))
}
