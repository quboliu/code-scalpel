package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// --- GetCallersTool ---

type GetCallersTool struct{ CallGraph query.CallGraphReader }

func (t *GetCallersTool) Name() string { return "get_callers" }
func (t *GetCallersTool) Description() string {
	return "查找调用指定函数/方法的所有上游调用者，支持多层递归"
}
func (t *GetCallersTool) IsReadOnly() bool             { return true }
func (t *GetCallersTool) IsConcurrencySafe() bool      { return true }
func (t *GetCallersTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetCallersTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "function_id", Type: "string", Required: true, Description: "函数实体 ID 或 qualified_name"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "最大深度，默认 3"},
	}
}

func (t *GetCallersTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "function_id")
}

func (t *GetCallersTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.CallGraph == nil {
		return nil, fmt.Errorf("graph call graph reader not configured")
	}
	return t.CallGraph.Callers(ctx, getString(args, "project_id"), getString(args, "function_id"), getInt(args, "max_depth", 3))
}

// --- GetCalleesTool ---

type GetCalleesTool struct{ CallGraph query.CallGraphReader }

func (t *GetCalleesTool) Name() string { return "get_callees" }
func (t *GetCalleesTool) Description() string {
	return "查找指定函数/方法调用的所有下游被调用者，支持多层递归"
}
func (t *GetCalleesTool) IsReadOnly() bool             { return true }
func (t *GetCalleesTool) IsConcurrencySafe() bool      { return true }
func (t *GetCalleesTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetCalleesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "function_id", Type: "string", Required: true, Description: "函数实体 ID 或 qualified_name"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "最大深度，默认 3"},
	}
}

func (t *GetCalleesTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "function_id")
}

func (t *GetCalleesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.CallGraph == nil {
		return nil, fmt.Errorf("graph call graph reader not configured")
	}
	return t.CallGraph.Callees(ctx, getString(args, "project_id"), getString(args, "function_id"), getInt(args, "max_depth", 3))
}

// --- GetCallPathTool ---

type GetCallPathTool struct{ CallGraph query.CallGraphReader }

func (t *GetCallPathTool) Name() string { return "get_call_path" }
func (t *GetCallPathTool) Description() string {
	return "查找两个函数之间的最短调用路径"
}
func (t *GetCallPathTool) IsReadOnly() bool             { return true }
func (t *GetCallPathTool) IsConcurrencySafe() bool      { return true }
func (t *GetCallPathTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetCallPathTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "from_id", Type: "string", Required: true, Description: "起始函数 ID"},
		{Name: "to_id", Type: "string", Required: true, Description: "目标函数 ID"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "最大深度，默认 10"},
	}
}

func (t *GetCallPathTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	if err := requireString(args, "from_id"); err != nil {
		return err
	}
	return requireString(args, "to_id")
}

func (t *GetCallPathTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.CallGraph == nil {
		return nil, fmt.Errorf("graph call graph reader not configured")
	}
	return t.CallGraph.CallPath(ctx, getString(args, "project_id"), getString(args, "from_id"), getString(args, "to_id"), getInt(args, "max_depth", 10))
}

// --- GetCallHotspotsTool ---

type GetCallHotspotsTool struct{ CallGraph query.CallGraphReader }

func (t *GetCallHotspotsTool) Name() string { return "get_call_hotspots" }
func (t *GetCallHotspotsTool) Description() string {
	return "获取项目中被调用次数最多的函数/方法（调用热点），用于识别核心入口和关键依赖"
}
func (t *GetCallHotspotsTool) IsReadOnly() bool             { return true }
func (t *GetCallHotspotsTool) IsConcurrencySafe() bool      { return true }
func (t *GetCallHotspotsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetCallHotspotsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "limit", Type: "integer", Required: false, Description: "返回数量，默认 20"},
	}
}

func (t *GetCallHotspotsTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *GetCallHotspotsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.CallGraph == nil {
		return nil, fmt.Errorf("graph call graph reader not configured")
	}
	return t.CallGraph.CallHotspots(ctx, getString(args, "project_id"), getInt(args, "limit", 20))
}
