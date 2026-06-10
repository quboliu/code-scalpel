package tools

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

type GetFileDeclarationsTool struct{ Client *neo4jclient.Client }

func (t *GetFileDeclarationsTool) Name() string { return "get_file_declarations" }
func (t *GetFileDeclarationsTool) Description() string {
	return "获取指定源文件中定义的所有代码实体"
}
func (t *GetFileDeclarationsTool) IsReadOnly() bool             { return true }
func (t *GetFileDeclarationsTool) IsConcurrencySafe() bool      { return true }
func (t *GetFileDeclarationsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetFileDeclarationsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "file", Type: "string", Required: true, Description: "源文件相对路径"},
	}
}

func (t *GetFileDeclarationsTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "file")
}

func (t *GetFileDeclarationsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	return t.Client.GetFileDeclarations(ctx, getString(args, "project_id"), getString(args, "file"))
}
