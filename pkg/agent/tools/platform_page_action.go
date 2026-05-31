package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// --- RequestPageActionTool ---

type RequestPageActionTool struct{}

func (t *RequestPageActionTool) Name() string { return "request_page_action" }
func (t *RequestPageActionTool) Description() string {
	return "请求前端执行当前页面上的一个白名单动作（如导航到某个 tab、切换视图）。action_id 必须来自系统提示里「当前页面上下文」的 actions 白名单。前端会校验白名单后执行；本工具仅发出请求信号。"
}
func (t *RequestPageActionTool) IsReadOnly() bool             { return false }
func (t *RequestPageActionTool) IsConcurrencySafe() bool      { return false }
func (t *RequestPageActionTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *RequestPageActionTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "action_id", Type: "string", Required: true, Description: "要触发的页面动作 id（白名单内）"},
		{Name: "params", Type: "object", Required: false, Description: "动作参数（键值对），如导航目标需要的 id"},
	}
}

func (t *RequestPageActionTool) Validate(args map[string]any) error {
	return requireString(args, "action_id")
}

func (t *RequestPageActionTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	actionID := getString(args, "action_id")
	if actionID == "" {
		return nil, fmt.Errorf("action_id is required")
	}

	return map[string]any{
		"status":    "requested",
		"action_id": actionID,
		"message":   fmt.Sprintf("已向前端发出页面动作请求：%s。前端将在校验白名单后执行。", actionID),
	}, nil
}
