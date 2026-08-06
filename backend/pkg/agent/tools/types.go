package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// --- AnalyzeImpactTool ---

type AnalyzeImpactTool struct{ Relations query.EntityRelationReader }

func (t *AnalyzeImpactTool) Name() string { return "analyze_impact" }
func (t *AnalyzeImpactTool) Description() string {
	return "分析修改指定实体后的影响范围，包括直接/间接调用者、接口实现者、字段读写者"
}
func (t *AnalyzeImpactTool) IsReadOnly() bool             { return true }
func (t *AnalyzeImpactTool) IsConcurrencySafe() bool      { return true }
func (t *AnalyzeImpactTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *AnalyzeImpactTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "entity_id", Type: "string", Required: true, Description: "要分析的实体 ID"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "最大深度，默认 3"},
	}
}

func (t *AnalyzeImpactTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "entity_id")
}

func (t *AnalyzeImpactTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Relations == nil {
		return nil, fmt.Errorf("graph entity relation reader not configured")
	}
	return t.Relations.Impact(ctx, getString(args, "project_id"), getString(args, "entity_id"), getInt(args, "max_depth", 3))
}

// --- GetImplementationsTool ---

type GetImplementationsTool struct{ Relations query.EntityRelationReader }

func (t *GetImplementationsTool) Name() string { return "get_implementations" }
func (t *GetImplementationsTool) Description() string {
	return "查找实现了指定接口的所有类型"
}
func (t *GetImplementationsTool) IsReadOnly() bool             { return true }
func (t *GetImplementationsTool) IsConcurrencySafe() bool      { return true }
func (t *GetImplementationsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetImplementationsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "interface_id", Type: "string", Required: true, Description: "接口实体 ID"},
	}
}

func (t *GetImplementationsTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "interface_id")
}

func (t *GetImplementationsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Relations == nil {
		return nil, fmt.Errorf("graph entity relation reader not configured")
	}
	return t.Relations.Implementations(ctx, getString(args, "project_id"), getString(args, "interface_id"))
}

// --- GetInterfacesOfTool ---

type GetInterfacesOfTool struct{ Relations query.EntityRelationReader }

func (t *GetInterfacesOfTool) Name() string                 { return "get_interfaces_of" }
func (t *GetInterfacesOfTool) Description() string          { return "查找指定类型实现的所有接口" }
func (t *GetInterfacesOfTool) IsReadOnly() bool             { return true }
func (t *GetInterfacesOfTool) IsConcurrencySafe() bool      { return true }
func (t *GetInterfacesOfTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetInterfacesOfTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "type_id", Type: "string", Required: true, Description: "类型实体 ID"},
	}
}

func (t *GetInterfacesOfTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "type_id")
}

func (t *GetInterfacesOfTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Relations == nil {
		return nil, fmt.Errorf("graph entity relation reader not configured")
	}
	return t.Relations.InterfacesOf(ctx, getString(args, "project_id"), getString(args, "type_id"))
}

// --- GetFieldAccessTool ---

type GetFieldAccessTool struct{ Relations query.EntityRelationReader }

func (t *GetFieldAccessTool) Name() string { return "get_field_access" }
func (t *GetFieldAccessTool) Description() string {
	return "查询指定结构体字段被哪些函数读取或写入"
}
func (t *GetFieldAccessTool) IsReadOnly() bool             { return true }
func (t *GetFieldAccessTool) IsConcurrencySafe() bool      { return true }
func (t *GetFieldAccessTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetFieldAccessTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "field_id", Type: "string", Required: true, Description: "字段实体 ID"},
	}
}

func (t *GetFieldAccessTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "field_id")
}

func (t *GetFieldAccessTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Relations == nil {
		return nil, fmt.Errorf("graph entity relation reader not configured")
	}
	return t.Relations.FieldAccess(ctx, getString(args, "project_id"), getString(args, "field_id"))
}
