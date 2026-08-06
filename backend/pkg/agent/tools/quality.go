package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// --- DetectWriteConflictsTool ---

type DetectWriteConflictsTool struct{ Quality query.QualityReader }

func (t *DetectWriteConflictsTool) Name() string { return "detect_write_conflicts" }
func (t *DetectWriteConflictsTool) Description() string {
	return "检测被多个函数同时写入的字段（潜在并发冲突风险点）"
}
func (t *DetectWriteConflictsTool) IsReadOnly() bool             { return true }
func (t *DetectWriteConflictsTool) IsConcurrencySafe() bool      { return true }
func (t *DetectWriteConflictsTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *DetectWriteConflictsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
	}
}

func (t *DetectWriteConflictsTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *DetectWriteConflictsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Quality == nil {
		return nil, fmt.Errorf("graph quality reader not configured")
	}
	return t.Quality.WriteConflicts(ctx, getString(args, "project_id"))
}

// --- GetComplexityReportTool ---

type GetComplexityReportTool struct{ Quality query.QualityReader }

func (t *GetComplexityReportTool) Name() string { return "get_complexity_report" }
func (t *GetComplexityReportTool) Description() string {
	return "获取圈复杂度最高的函数排名，识别需要重构的复杂函数"
}
func (t *GetComplexityReportTool) IsReadOnly() bool             { return true }
func (t *GetComplexityReportTool) IsConcurrencySafe() bool      { return true }
func (t *GetComplexityReportTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetComplexityReportTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "min_complexity", Type: "integer", Required: false, Description: "最低复杂度阈值，默认 5"},
		{Name: "limit", Type: "integer", Required: false, Description: "返回数量，默认 50"},
	}
}

func (t *GetComplexityReportTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *GetComplexityReportTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Quality == nil {
		return nil, fmt.Errorf("graph quality reader not configured")
	}
	return t.Quality.ComplexityReport(ctx, getString(args, "project_id"), getInt(args, "min_complexity", 5), getInt(args, "limit", 50))
}

// --- DetectDeadCodeTool ---

type DetectDeadCodeTool struct{ Quality query.QualityReader }

func (t *DetectDeadCodeTool) Name() string { return "detect_dead_code" }
func (t *DetectDeadCodeTool) Description() string {
	return "检测未被任何函数调用的导出函数（潜在死代码）"
}
func (t *DetectDeadCodeTool) IsReadOnly() bool             { return true }
func (t *DetectDeadCodeTool) IsConcurrencySafe() bool      { return true }
func (t *DetectDeadCodeTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *DetectDeadCodeTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "exclude_patterns", Type: "array", Required: false, Description: "排除的模式列表"},
	}
}

func (t *DetectDeadCodeTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *DetectDeadCodeTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Quality == nil {
		return nil, fmt.Errorf("graph quality reader not configured")
	}
	return t.Quality.DeadCode(ctx, getString(args, "project_id"), getStringSlice(args, "exclude_patterns"))
}

// --- GetGoroutineLaunchesTool ---

type GetGoroutineLaunchesTool struct{ Quality query.QualityReader }

func (t *GetGoroutineLaunchesTool) Name() string { return "get_goroutine_launches" }
func (t *GetGoroutineLaunchesTool) Description() string {
	return "获取项目中所有 goroutine 启动点（go 语句）的位置和函数信息"
}
func (t *GetGoroutineLaunchesTool) IsReadOnly() bool             { return true }
func (t *GetGoroutineLaunchesTool) IsConcurrencySafe() bool      { return true }
func (t *GetGoroutineLaunchesTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *GetGoroutineLaunchesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
	}
}

func (t *GetGoroutineLaunchesTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *GetGoroutineLaunchesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Quality == nil {
		return nil, fmt.Errorf("graph quality reader not configured")
	}
	return t.Quality.GoroutineLaunches(ctx, getString(args, "project_id"))
}
