package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

// RoutineProvider 是 Cody 例程管理工具依赖的窄接口（由 *routine.Service 满足）。
// 这些工具**只挂在交互 Cody 表面**——绝不进例程 Run 的 toolset（防自我复制，
// ADR 0017 决策五/六）。结构性保证：例程 Run 用只读 allowlist，下列写工具非只读
// 自动被排除，即便注册在全局 registry 也到不了无人值守的 Run。
type RoutineProvider interface {
	List(ctx context.Context, userID uuid.UUID) ([]models.Routine, error)
	Create(ctx context.Context, ownerID uuid.UUID, in routine.CreateInput) (*models.Routine, error)
	SetState(ctx context.Context, userID, id uuid.UUID, state models.RoutineState) (*models.Routine, error)
	Delete(ctx context.Context, userID, id uuid.UUID) error
	TriggerNow(ctx context.Context, userID, id uuid.UUID) (*models.RoutineRun, error)
	ListHandlers() []routine.HandlerSpec
}

// --- 小工具：参数取值（容错） ---

func argString(args map[string]any, key string) string {
	if v, ok := args[key].(string); ok {
		return strings.TrimSpace(v)
	}
	return ""
}

func argStringSlice(args map[string]any, key string) []string {
	raw, ok := args[key].([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(raw))
	for _, v := range raw {
		if s, ok := v.(string); ok && strings.TrimSpace(s) != "" {
			out = append(out, strings.TrimSpace(s))
		}
	}
	return out
}

func argIntPtr(args map[string]any, key string) *int {
	switch n := args[key].(type) {
	case float64:
		v := int(n)
		return &v
	case int:
		return &n
	}
	return nil
}

func routineActor(ctx context.Context) (uuid.UUID, error) {
	uid, ok := agent.ActorUserIDFromContext(ctx)
	if !ok {
		return uuid.Nil, fmt.Errorf("no authenticated user in context")
	}
	return uid, nil
}

// === list_routine_handlers ===

// ListRoutineHandlersTool 让 Cody 列出可选的预制 handler（挑选 handler 内核时用）。
type ListRoutineHandlersTool struct{ Routines RoutineProvider }

func (t *ListRoutineHandlersTool) Name() string { return "list_routine_handlers" }
func (t *ListRoutineHandlersTool) Description() string {
	return "列出平台预制的确定性例程 handler（key/标题/说明/参数）。当用户想要一个'纯规则、非 AI'的定时任务时，用它挑一个 handler 再 create_routine(kind=handler)。"
}
func (t *ListRoutineHandlersTool) IsReadOnly() bool                  { return true }
func (t *ListRoutineHandlersTool) IsConcurrencySafe() bool           { return true }
func (t *ListRoutineHandlersTool) Category() agent.ToolCategory      { return agent.ToolCategoryPlatform }
func (t *ListRoutineHandlersTool) Parameters() []agent.ToolParam     { return nil }
func (t *ListRoutineHandlersTool) Validate(args map[string]any) error { return nil }
func (t *ListRoutineHandlersTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	return map[string]any{"handlers": t.Routines.ListHandlers()}, nil
}

// === list_routines ===

// ListRoutinesTool 让 Cody 列出用户已有的例程（查/停/改前先列）。
type ListRoutinesTool struct{ Routines RoutineProvider }

func (t *ListRoutinesTool) Name() string { return "list_routines" }
func (t *ListRoutinesTool) Description() string {
	return "列出当前用户的全部定时例程（id/名称/状态/调度/下次触发/连续失败数）。用户问'我有哪些定时任务'或要停/删某条前，先用它。"
}
func (t *ListRoutinesTool) IsReadOnly() bool                  { return true }
func (t *ListRoutinesTool) IsConcurrencySafe() bool           { return true }
func (t *ListRoutinesTool) Category() agent.ToolCategory      { return agent.ToolCategoryPlatform }
func (t *ListRoutinesTool) Parameters() []agent.ToolParam     { return nil }
func (t *ListRoutinesTool) Validate(args map[string]any) error { return nil }
func (t *ListRoutinesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	rs, err := t.Routines.List(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(rs))
	for i := range rs {
		r := &rs[i]
		out = append(out, map[string]any{
			"id": r.ID, "name": r.Name, "kind": r.Kind, "state": r.State,
			"schedule": fmt.Sprintf("%s:%s", r.ScheduleKind, r.ScheduleExpr),
			"next_run_at": r.NextRunAt, "consecutive_failures": r.ConsecutiveFailures,
		})
	}
	return map[string]any{"routines": out}, nil
}

// === create_routine ===

// CreateRoutineTool 让 Cody 把用户对话意图落成一条例程（origin=cody）。
// 执行语义 = arm-the-turn（ADR 0017 决策六 A）：Cody **必须先把要建的例程摘要
// （跑什么/何时跑/作用域）讲给用户、得到明确确认后**才调用本工具。
type CreateRoutineTool struct{ Routines RoutineProvider }

func (t *CreateRoutineTool) Name() string { return "create_routine" }
func (t *CreateRoutineTool) Description() string {
	return "创建一条定时例程。⚠️ 调用前必须先用自然语言把'跑什么 + 何时跑（已解析的 cron + 时区）+ 作用域'摘要给用户并取得明确确认（不要静默创建）。kind=agentic 时填 prompt(+可选 skills)；kind=handler 时填 handler_key(+可选 params_json)。schedule_kind ∈ {cron(5段),interval(如2h),once(RFC3339)}。agentic 最小间隔1小时、handler 最小5分钟、每人最多20条活跃。"
}
func (t *CreateRoutineTool) IsReadOnly() bool             { return false }
func (t *CreateRoutineTool) IsConcurrencySafe() bool      { return false }
func (t *CreateRoutineTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }
func (t *CreateRoutineTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "name", Type: "string", Required: true, Description: "例程名称"},
		{Name: "kind", Type: "string", Required: true, Description: "agentic 或 handler", Enum: []string{"agentic", "handler"}},
		{Name: "prompt", Type: "string", Required: false, Description: "agentic：到点要 agent 执行的自包含指令"},
		{Name: "skills", Type: "array", Required: false, Description: "agentic：要加载的 skill slug 列表"},
		{Name: "handler_key", Type: "string", Required: false, Description: "handler：预制 handler 的 key（见 list_routine_handlers）"},
		{Name: "params_json", Type: "string", Required: false, Description: "handler：参数 JSON 对象字符串"},
		{Name: "schedule_kind", Type: "string", Required: true, Description: "cron / interval / once", Enum: []string{"cron", "interval", "once"}},
		{Name: "schedule_expr", Type: "string", Required: true, Description: "cron 表达式 / 间隔(如2h) / RFC3339 时刻"},
		{Name: "timezone", Type: "string", Required: false, Description: "IANA 时区，如 Asia/Singapore（默认 UTC）"},
		{Name: "repeat_times", Type: "integer", Required: false, Description: "运行几次后停（不填=永远）"},
	}
}
func (t *CreateRoutineTool) Validate(args map[string]any) error {
	if argString(args, "name") == "" {
		return fmt.Errorf("name required")
	}
	kind := argString(args, "kind")
	switch kind {
	case "agentic":
		if argString(args, "prompt") == "" {
			return fmt.Errorf("agentic routine requires prompt")
		}
	case "handler":
		if argString(args, "handler_key") == "" {
			return fmt.Errorf("handler routine requires handler_key")
		}
	default:
		return fmt.Errorf("kind must be agentic or handler")
	}
	if argString(args, "schedule_kind") == "" || argString(args, "schedule_expr") == "" {
		return fmt.Errorf("schedule_kind and schedule_expr required")
	}
	return nil
}
func (t *CreateRoutineTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	var params map[string]any
	if pj := argString(args, "params_json"); pj != "" {
		_ = json.Unmarshal([]byte(pj), &params)
	}
	in := routine.CreateInput{
		Name:         argString(args, "name"),
		Origin:       models.RoutineOriginCody,
		Kind:         models.RoutineKind(argString(args, "kind")),
		Prompt:       argString(args, "prompt"),
		Skills:       argStringSlice(args, "skills"),
		HandlerKey:   argString(args, "handler_key"),
		Params:       params,
		ScheduleKind: models.RoutineScheduleKind(argString(args, "schedule_kind")),
		ScheduleExpr: argString(args, "schedule_expr"),
		Timezone:     argString(args, "timezone"),
		RepeatTimes:  argIntPtr(args, "repeat_times"),
	}
	r, err := t.Routines.Create(ctx, uid, in)
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"created": true, "id": r.ID, "name": r.Name, "state": r.State, "next_run_at": r.NextRunAt,
		"message": fmt.Sprintf("例程《%s》已创建并启用，下次触发：%v", r.Name, r.NextRunAt),
	}, nil
}

// === routine 状态/触发工具（pause / resume / delete / trigger） ===

func routineIDArg(args map[string]any) (uuid.UUID, error) {
	return uuid.Parse(argString(args, "routine_id"))
}

func idParam() []agent.ToolParam {
	return []agent.ToolParam{{Name: "routine_id", Type: "string", Required: true, Description: "例程 id（来自 list_routines）"}}
}

// PauseRoutineTool 暂停一条例程。
type PauseRoutineTool struct{ Routines RoutineProvider }

func (t *PauseRoutineTool) Name() string                  { return "pause_routine" }
func (t *PauseRoutineTool) Description() string            { return "暂停一条定时例程（停止后续触发，保留配置与历史）。" }
func (t *PauseRoutineTool) IsReadOnly() bool               { return false }
func (t *PauseRoutineTool) IsConcurrencySafe() bool        { return false }
func (t *PauseRoutineTool) Category() agent.ToolCategory   { return agent.ToolCategoryPlatform }
func (t *PauseRoutineTool) Parameters() []agent.ToolParam  { return idParam() }
func (t *PauseRoutineTool) Validate(args map[string]any) error {
	_, err := routineIDArg(args)
	return err
}
func (t *PauseRoutineTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	id, _ := routineIDArg(args)
	r, err := t.Routines.SetState(ctx, uid, id, models.RoutineStatePaused)
	if err != nil {
		return nil, err
	}
	return map[string]any{"paused": true, "id": r.ID, "name": r.Name}, nil
}

// ResumeRoutineTool 恢复一条例程。
type ResumeRoutineTool struct{ Routines RoutineProvider }

func (t *ResumeRoutineTool) Name() string                 { return "resume_routine" }
func (t *ResumeRoutineTool) Description() string           { return "恢复（重新启用）一条已暂停的定时例程，重算下次触发时间。" }
func (t *ResumeRoutineTool) IsReadOnly() bool              { return false }
func (t *ResumeRoutineTool) IsConcurrencySafe() bool       { return false }
func (t *ResumeRoutineTool) Category() agent.ToolCategory  { return agent.ToolCategoryPlatform }
func (t *ResumeRoutineTool) Parameters() []agent.ToolParam { return idParam() }
func (t *ResumeRoutineTool) Validate(args map[string]any) error {
	_, err := routineIDArg(args)
	return err
}
func (t *ResumeRoutineTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	id, _ := routineIDArg(args)
	r, err := t.Routines.SetState(ctx, uid, id, models.RoutineStateEnabled)
	if err != nil {
		return nil, err
	}
	return map[string]any{"resumed": true, "id": r.ID, "name": r.Name, "next_run_at": r.NextRunAt}, nil
}

// DeleteRoutineTool 删除一条例程。
type DeleteRoutineTool struct{ Routines RoutineProvider }

func (t *DeleteRoutineTool) Name() string                 { return "delete_routine" }
func (t *DeleteRoutineTool) Description() string           { return "删除一条定时例程。⚠️ 不可恢复，调用前请向用户确认。" }
func (t *DeleteRoutineTool) IsReadOnly() bool              { return false }
func (t *DeleteRoutineTool) IsConcurrencySafe() bool       { return false }
func (t *DeleteRoutineTool) Category() agent.ToolCategory  { return agent.ToolCategoryPlatform }
func (t *DeleteRoutineTool) Parameters() []agent.ToolParam { return idParam() }
func (t *DeleteRoutineTool) Validate(args map[string]any) error {
	_, err := routineIDArg(args)
	return err
}
func (t *DeleteRoutineTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	id, _ := routineIDArg(args)
	if err := t.Routines.Delete(ctx, uid, id); err != nil {
		return nil, err
	}
	return map[string]any{"deleted": true, "id": id}, nil
}

// TriggerRoutineNowTool 立即手动触发一次例程。
type TriggerRoutineNowTool struct{ Routines RoutineProvider }

func (t *TriggerRoutineNowTool) Name() string                 { return "trigger_routine_now" }
func (t *TriggerRoutineNowTool) Description() string           { return "立即手动触发一条例程跑一次（不影响其正常调度）。" }
func (t *TriggerRoutineNowTool) IsReadOnly() bool              { return false }
func (t *TriggerRoutineNowTool) IsConcurrencySafe() bool       { return false }
func (t *TriggerRoutineNowTool) Category() agent.ToolCategory  { return agent.ToolCategoryPlatform }
func (t *TriggerRoutineNowTool) Parameters() []agent.ToolParam { return idParam() }
func (t *TriggerRoutineNowTool) Validate(args map[string]any) error {
	_, err := routineIDArg(args)
	return err
}
func (t *TriggerRoutineNowTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	uid, err := routineActor(ctx)
	if err != nil {
		return nil, err
	}
	id, _ := routineIDArg(args)
	run, err := t.Routines.TriggerNow(ctx, uid, id)
	if err != nil {
		return nil, err
	}
	return map[string]any{"triggered": true, "run_id": run.ID, "status": run.Status}, nil
}

// RegisterRoutineTools 把全部例程管理工具注册进交互 Cody 的 registry。
// 注意：**只在交互表面调用**，例程 Run 面绝不调用此函数（防自我复制）。
func RegisterRoutineTools(r *agent.ToolRegistry, p RoutineProvider) {
	if p == nil {
		return
	}
	r.MustRegister(&ListRoutineHandlersTool{Routines: p})
	r.MustRegister(&ListRoutinesTool{Routines: p})
	r.MustRegister(&CreateRoutineTool{Routines: p})
	r.MustRegister(&PauseRoutineTool{Routines: p})
	r.MustRegister(&ResumeRoutineTool{Routines: p})
	r.MustRegister(&DeleteRoutineTool{Routines: p})
	r.MustRegister(&TriggerRoutineNowTool{Routines: p})
}
