package routine

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

// AgentLauncher 是 agentic 例程内核的启动器（由 pkg/agent.Engine 实现）。
// 用接口解耦，避免 pkg/routine 直接依赖 engine 具体类型。
type AgentLauncher interface {
	RunRoutineAgentic(ctx context.Context, ownerID, routineID, conversationID uuid.UUID, query string, allowedTools []string, options map[string]string) (uuid.UUID, error)
}

// ReadOnlyToolNamesFunc 返回当前注册表里全部只读工具名——agentic 例程未声明
// toolset 时的安全默认（A 档：只读优先，写自己地盘类后续显式放开）。
type ReadOnlyToolNamesFunc func() []string

var eventPublisher events.Publisher

func SetEventPublisher(publisher events.Publisher) {
	eventPublisher = publisher
}

// RunDispatcher 实现 Service.Dispatcher：把一次触发派活到执行后端。
//   - agentic → engine.RunRoutineAgentic（隔离 session），完成由 reconcile 轮询回写
//   - handler → 进程内联执行确定性 handler（避开 jobs 表 ProjectID/Language NOT NULL 约束）
type RunDispatcher struct {
	db          *gorm.DB
	handlers    *HandlerRegistry
	launcher    AgentLauncher
	deps        HandlerDeps
	defaultTool ReadOnlyToolNamesFunc
	now         func() time.Time
}

// NewRunDispatcher 构造派活器。launcher 可为 nil（仅 handler 例程时）。
func NewRunDispatcher(db *gorm.DB, handlers *HandlerRegistry, launcher AgentLauncher, deps HandlerDeps, defaultTool ReadOnlyToolNamesFunc) *RunDispatcher {
	return &RunDispatcher{db: db, handlers: handlers, launcher: launcher, deps: deps, defaultTool: defaultTool, now: time.Now}
}

// Dispatch 建一条 RoutineRun 并启动执行。
func (d *RunDispatcher) Dispatch(ctx context.Context, r *models.Routine, trigger models.RoutineRunTrigger) (*models.RoutineRun, error) {
	now := d.now()
	run := &models.RoutineRun{
		RoutineID: r.ID,
		UserID:    r.OwnerID,
		Trigger:   trigger,
		Status:    models.RoutineRunPending,
		StartedAt: &now,
	}
	if err := d.db.WithContext(ctx).Create(run).Error; err != nil {
		return nil, err
	}

	switch r.Kind {
	case models.RoutineKindAgentic:
		if d.launcher == nil {
			d.finalize(run, r, models.RoutineRunFailed, "", "agent launcher not wired")
			return run, nil
		}
		allowed := DecodeStringSlice(r.EnabledToolsets)
		if len(allowed) == 0 && d.defaultTool != nil {
			allowed = d.defaultTool() // A 档安全默认：只读工具
		}
		allowed = stripRoutineTools(allowed) // 纵深防御：无人值守 Run 绝不持有例程管理工具
		convID := uuid.New()                 // 每 Run 隔离对话
		sessionID, err := d.launcher.RunRoutineAgentic(ctx, r.OwnerID, r.ID, convID, r.Prompt, allowed, nil)
		if err != nil {
			d.finalize(run, r, models.RoutineRunFailed, "", "launch: "+err.Error())
			return run, nil
		}
		run.SessionID = &sessionID
		run.Status = models.RoutineRunRunning
		d.db.WithContext(ctx).Model(run).Updates(map[string]any{"session_id": sessionID, "status": models.RoutineRunRunning})

	case models.RoutineKindHandler:
		run.Status = models.RoutineRunRunning
		d.db.WithContext(ctx).Model(run).Update("status", models.RoutineRunRunning)
		go d.runHandler(r, run)

	default:
		d.finalize(run, r, models.RoutineRunFailed, "", "unknown routine kind: "+string(r.Kind))
	}
	return run, nil
}

// runHandler 内联执行 handler 例程（独立 goroutine，不阻塞调度 ticker）。
func (d *RunDispatcher) runHandler(r *models.Routine, run *models.RoutineRun) {
	ctx := context.Background()
	h, ok := d.handlers.Get(r.HandlerKey)
	if !ok {
		d.finalize(run, r, models.RoutineRunFailed, "", "unknown handler_key: "+r.HandlerKey)
		return
	}
	summary, err := func() (s string, e error) {
		defer func() {
			if rec := recover(); rec != nil {
				e = fmt.Errorf("handler panic: %v", rec)
			}
		}()
		return h.Run(ctx, d.deps, HandlerInput{
			OwnerID:   r.OwnerID,
			ProjectID: r.ProjectID,
			RoutineID: r.ID,
			RunID:     run.ID,
			Params:    DecodeParams(r.Params),
		})
	}()
	if err != nil {
		d.finalize(run, r, models.RoutineRunFailed, summary, err.Error())
		return
	}
	d.finalize(run, r, models.RoutineRunSuccess, summary, "")
}

// finalize 落 RoutineRun 终态 + 更新例程计数器 + 熔断（连续失败达阈值则 pause）。
func (d *RunDispatcher) finalize(run *models.RoutineRun, r *models.Routine, status models.RoutineRunStatus, summary, errMsg string) {
	FinalizeRun(d.db, run, r.ID, status, summary, errMsg, d.now())
}

// FinalizeRun 是 run 终态回写的单一实现，dispatcher（handler）与 reconcile（agentic）共用。
// 事务内：更新 run + 例程 last_run_at / consecutive_failures，失败累计达阈值则熔断暂停。
func FinalizeRun(db *gorm.DB, run *models.RoutineRun, routineID uuid.UUID, status models.RoutineRunStatus, summary, errMsg string, now time.Time) {
	dur := 0
	if run.StartedAt != nil {
		dur = int(now.Sub(*run.StartedAt).Milliseconds())
	}
	var projectID *uuid.UUID
	_ = db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.RoutineRun{}).Where("id = ?", run.ID).Updates(map[string]any{
			"status":         status,
			"completed_at":   now,
			"duration_ms":    dur,
			"error_message":  truncate(errMsg, 2000),
			"output_summary": truncate(summary, 4000),
		}).Error; err != nil {
			return err
		}
		var r models.Routine
		if err := tx.First(&r, "id = ?", routineID).Error; err != nil {
			return err
		}
		projectID = r.ProjectID
		updates := map[string]any{"last_run_at": now}
		switch status {
		case models.RoutineRunSuccess:
			updates["consecutive_failures"] = 0
		case models.RoutineRunFailed, models.RoutineRunTimeout:
			cf := r.ConsecutiveFailures + 1
			updates["consecutive_failures"] = cf
			if cf >= MaxConsecutiveFailures {
				updates["state"] = models.RoutineStatePaused // 熔断
			}
		}
		return tx.Model(&models.Routine{}).Where("id = ?", routineID).Updates(updates).Error
	})
	payload := map[string]any{
		"routine_id":     routineID.String(),
		"routine_run_id": run.ID.String(),
		"owner_id":       run.UserID.String(),
		"status":         string(status),
		"completed_at":   now.UTC().Format(time.RFC3339Nano),
	}
	if projectID != nil {
		payload["project_id"] = projectID.String()
	}
	events.PublishBestEffort(context.Background(), eventPublisher, nil, events.Event{
		Type:    events.TypeRoutineRunFinished,
		Payload: payload,
	})
}

// stripRoutineTools 从工具 allowlist 中剔除任何例程管理工具（名字含 "routine"）。
// 这是防自我复制的纵深防御：即便例程的 EnabledToolsets 被误配/被注入塞进 create_routine
// 之类，无人值守的 Run 也永远拿不到——例程不能造例程（ADR 0017 决策五/六）。
func stripRoutineTools(names []string) []string {
	out := make([]string, 0, len(names))
	for _, n := range names {
		if strings.Contains(strings.ToLower(n), "routine") {
			continue
		}
		out = append(out, n)
	}
	return out
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}

// ReadOnlyNames 从 names+isReadOnly 对里筛只读工具名，排序去抖。供 wiring 构造默认 allowlist。
func ReadOnlyNames(pairs map[string]bool) []string {
	out := make([]string, 0, len(pairs))
	for name, ro := range pairs {
		if ro {
			out = append(out, name)
		}
	}
	sort.Strings(out)
	return out
}
