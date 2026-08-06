package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// --- GetTransitiveDepsTool ---

type GetTransitiveDepsTool struct{ Dependency query.DependencyReader }

func (t *GetTransitiveDepsTool) Name() string { return "get_transitive_deps" }
func (t *GetTransitiveDepsTool) Description() string {
	return "获取指定包的传递性依赖（该包直接和间接导入的所有包）"
}
func (t *GetTransitiveDepsTool) IsReadOnly() bool             { return true }
func (t *GetTransitiveDepsTool) IsConcurrencySafe() bool      { return true }
func (t *GetTransitiveDepsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetTransitiveDepsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "package", Type: "string", Required: true, Description: "包路径"},
		{Name: "max_depth", Type: "integer", Required: false, Description: "最大深度，默认 5"},
	}
}

func (t *GetTransitiveDepsTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "package")
}

func (t *GetTransitiveDepsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Dependency == nil {
		return nil, fmt.Errorf("graph dependency reader not configured")
	}
	return t.Dependency.TransitiveDeps(ctx, getString(args, "project_id"), getString(args, "package"), getInt(args, "max_depth", 5))
}

// --- DetectCircularDepsTool ---

type DetectCircularDepsTool struct{ Dependency query.DependencyReader }

func (t *DetectCircularDepsTool) Name() string { return "detect_circular_deps" }
func (t *DetectCircularDepsTool) Description() string {
	return "检测项目中所有包级别的循环依赖路径"
}
func (t *DetectCircularDepsTool) IsReadOnly() bool             { return true }
func (t *DetectCircularDepsTool) IsConcurrencySafe() bool      { return true }
func (t *DetectCircularDepsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *DetectCircularDepsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
	}
}

func (t *DetectCircularDepsTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *DetectCircularDepsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Dependency == nil {
		return nil, fmt.Errorf("graph dependency reader not configured")
	}
	return t.Dependency.CircularDeps(ctx, getString(args, "project_id"))
}

// --- GetCouplingReportTool ---

type GetCouplingReportTool struct{ Dependency query.DependencyReader }

func (t *GetCouplingReportTool) Name() string { return "get_coupling_report" }
func (t *GetCouplingReportTool) Description() string {
	return "获取包级别的耦合度报告，包含传入/传出耦合和不稳定性指标"
}
func (t *GetCouplingReportTool) IsReadOnly() bool             { return true }
func (t *GetCouplingReportTool) IsConcurrencySafe() bool      { return true }
func (t *GetCouplingReportTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetCouplingReportTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
	}
}

func (t *GetCouplingReportTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *GetCouplingReportTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Dependency == nil {
		return nil, fmt.Errorf("graph dependency reader not configured")
	}
	return t.Dependency.CouplingReport(ctx, getString(args, "project_id"))
}
