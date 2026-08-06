package models

import (
	"time"

	"github.com/google/uuid"
)

// Routine（定时例程）是自包含、owner-scoped、可定时触发的循环任务单元——
// 「和 Cody 对话添加自定义定时任务」落地的核心实体（详见 docs/adr/0017 + CONTEXT.md「定时例程」簇）。
// 一条记录即全部：跑什么（agentic prompt+skills 或 handler+params）+ 何时跑 + 参数 + 属主 + 来源 + 状态。
// 决议：扁平自包含，非「定义层+绑定层」两层。

// RoutineOrigin 标识一条例程谁创建的——监控页「任务来源」筛选维度。
type RoutineOrigin string

const (
	RoutineOriginSystem RoutineOrigin = "system" // 平台预制 / seed
	RoutineOriginUser   RoutineOrigin = "user"   // 用户在 UI 手动建
	RoutineOriginCody   RoutineOrigin = "cody"   // 用户与 Cody 对话生成
)

// RoutineKind 区分内核执行形态（ADR 0017 决策三）。
type RoutineKind string

const (
	RoutineKindAgentic RoutineKind = "agentic" // prompt+skills → 统一 Harness
	RoutineKindHandler RoutineKind = "handler" // 平台预制确定性 handler，用户只挑+填参
)

// RoutineState 例程生命周期状态。
type RoutineState string

const (
	RoutineStateEnabled   RoutineState = "enabled"
	RoutineStatePaused    RoutineState = "paused"
	RoutineStateCompleted RoutineState = "completed" // 一次性 / repeat 跑完
)

// RoutineScheduleKind 调度类型。
type RoutineScheduleKind string

const (
	ScheduleKindCron     RoutineScheduleKind = "cron"     // 5 段 cron 表达式
	ScheduleKindInterval RoutineScheduleKind = "interval" // 如 "30m" / "2h" / "1d"
	ScheduleKindOnce     RoutineScheduleKind = "once"     // RFC3339 时刻，跑一次
)

// Visibility 复用统一资产模型口径（ADR 0013）：private / public。
const (
	RoutineVisibilityPrivate = "private"
	RoutineVisibilityPublic  = "public" // 预制 = public + 平台账户持有
)

// SideEffectLevelA = 读 + 写自己地盘 + 站内通知，禁删除/发布/外呼（ADR 0017 决策五，v1 固定）。
const SideEffectLevelA = "A"

// Routine 定时例程主表。
type Routine struct {
	ID           uuid.UUID     `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID      uuid.UUID     `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner        User          `gorm:"foreignKey:OwnerID" json:"-"`
	Name         string        `gorm:"not null;size:255" json:"name"`
	Description  string        `gorm:"type:text" json:"description,omitempty"`
	Origin       RoutineOrigin `gorm:"not null;size:16;index" json:"origin"`
	Visibility   string        `gorm:"not null;size:16;default:'private'" json:"visibility"`
	ForkedFromID *uuid.UUID    `gorm:"type:uuid;index" json:"forked_from_id,omitempty"`

	// 内核
	Kind            RoutineKind `gorm:"not null;size:16" json:"kind"`
	Prompt          string      `gorm:"type:text" json:"prompt,omitempty"`           // agentic
	Skills          string      `gorm:"type:text" json:"skills,omitempty"`           // agentic: JSON []string of skill slugs
	HandlerKey      string      `gorm:"size:64" json:"handler_key,omitempty"`        // handler
	Params          string      `gorm:"type:text" json:"params,omitempty"`           // JSON object
	EnabledToolsets string      `gorm:"type:text" json:"enabled_toolsets,omitempty"` // JSON []string；Run toolset 限制
	SideEffectLevel string      `gorm:"not null;size:8;default:'A'" json:"side_effect_level"`
	ProjectID       *uuid.UUID  `gorm:"type:uuid;index" json:"project_id,omitempty"` // 可选作用域项目

	// 调度
	ScheduleKind RoutineScheduleKind `gorm:"not null;size:8" json:"schedule_kind"`
	ScheduleExpr string              `gorm:"not null;size:100" json:"schedule_expr"`
	Timezone     string              `gorm:"not null;size:64;default:'UTC'" json:"timezone"`
	RepeatTimes  *int                `gorm:"" json:"repeat_times,omitempty"` // null=永远
	RepeatDone   int                 `gorm:"not null;default:0" json:"repeat_done"`

	// 运行时
	State               RoutineState `gorm:"not null;size:16;default:'enabled';index" json:"state"`
	NextRunAt           *time.Time   `gorm:"index" json:"next_run_at,omitempty"`
	LastRunAt           *time.Time   `json:"last_run_at,omitempty"`
	ConsecutiveFailures int          `gorm:"not null;default:0" json:"consecutive_failures"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the table name for Routine model.
func (Routine) TableName() string { return "routines" }

// IsActive 报告例程是否处于会被调度触发的状态。
func (r *Routine) IsActive() bool { return r.State == RoutineStateEnabled }

// RoutineRunStatus 一次运行的状态。
type RoutineRunStatus string

const (
	RoutineRunPending RoutineRunStatus = "pending"
	RoutineRunRunning RoutineRunStatus = "running"
	RoutineRunSuccess RoutineRunStatus = "success"
	RoutineRunFailed  RoutineRunStatus = "failed"
	RoutineRunSkipped RoutineRunStatus = "skipped" // 重叠跳过
	RoutineRunTimeout RoutineRunStatus = "timeout"
)

// RoutineRunTrigger 触发方式。
type RoutineRunTrigger string

const (
	RoutineTriggerScheduled RoutineRunTrigger = "scheduled"
	RoutineTriggerManual    RoutineRunTrigger = "manual"
)

// RoutineRun 一条例程被触发执行的一次实例（Run）。
type RoutineRun struct {
	ID        uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	RoutineID uuid.UUID         `gorm:"type:uuid;not null;index" json:"routine_id"`
	UserID    uuid.UUID         `gorm:"type:uuid;not null;index" json:"user_id"` // 冗余 owner，便于监控查询
	Trigger   RoutineRunTrigger `gorm:"not null;size:16" json:"trigger"`
	Status    RoutineRunStatus  `gorm:"not null;size:16;index" json:"status"`

	SessionID *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"` // agentic → agent_session
	JobID     *uuid.UUID `gorm:"type:uuid;index" json:"job_id,omitempty"`     // handler → jobs 行

	StartedAt     *time.Time `json:"started_at,omitempty"`
	CompletedAt   *time.Time `json:"completed_at,omitempty"`
	DurationMs    int        `gorm:"default:0" json:"duration_ms"`
	ErrorMessage  string     `gorm:"type:text" json:"error_message,omitempty"`
	OutputSummary string     `gorm:"type:text" json:"output_summary,omitempty"`

	CreatedAt time.Time `json:"created_at"`
}

// TableName returns the table name for RoutineRun model.
func (RoutineRun) TableName() string { return "routine_runs" }

// IsTerminal returns true if the run is in a terminal state.
func (r *RoutineRun) IsTerminal() bool {
	switch r.Status {
	case RoutineRunSuccess, RoutineRunFailed, RoutineRunSkipped, RoutineRunTimeout:
		return true
	default:
		return false
	}
}
