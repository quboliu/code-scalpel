package routine

import (
	"context"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Scheduler 是定时例程的调度内核——对标 hermes cron tick() 的 DB 版：
//   - 到点扫描：每 interval 用 FOR UPDATE SKIP LOCKED 取到点例程，派活 + 推进 next_run
//     （多 worker 实例安全，等价 hermes 文件锁）。
//   - 完成对账：轮询 running 的 agentic Run，从 agent_sessions 终态回写 RoutineRun + 熔断。
//
// 策略（ADR 0017 决策四）：循环类不补跑（next_run 始终算未来）；重叠跳过；按例程时区算。
type Scheduler struct {
	db         *gorm.DB
	dispatch   *RunDispatcher
	interval   time.Duration
	runTimeout time.Duration
	now        func() time.Time
	log        *slog.Logger
}

// NewScheduler 构造调度器。interval 默认 30s。
func NewScheduler(db *gorm.DB, dispatch *RunDispatcher, log *slog.Logger) *Scheduler {
	if log == nil {
		log = slog.Default()
	}
	return &Scheduler{
		db:         db,
		dispatch:   dispatch,
		interval:   30 * time.Second,
		runTimeout: 30 * time.Minute, // 单 Run 墙钟上限（超时标 timeout）
		now:        time.Now,
		log:        log,
	}
}

// Run 启动调度循环，阻塞至 ctx 取消。
func (s *Scheduler) Run(ctx context.Context) {
	s.log.Info("routine scheduler started", "interval", s.interval.String())
	ticker := time.NewTicker(s.interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			s.log.Info("routine scheduler stopped")
			return
		case <-ticker.C:
			s.tickDue(ctx)
			s.tickReconcile(ctx)
		}
	}
}

// tickDue 扫描到点例程并派活。
func (s *Scheduler) tickDue(ctx context.Context) {
	now := s.now()
	var due []models.Routine
	// FOR UPDATE SKIP LOCKED：多实例并发时各取各的，不重复触发。
	err := s.db.WithContext(ctx).
		Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
		Where("state = ? AND next_run_at IS NOT NULL AND next_run_at <= ?", models.RoutineStateEnabled, now).
		Order("next_run_at ASC").Limit(50).Find(&due).Error
	if err != nil {
		s.log.Error("routine due-scan failed", "error", err)
		return
	}
	for i := range due {
		r := &due[i]
		s.fireOne(ctx, r, now)
	}
}

func (s *Scheduler) fireOne(ctx context.Context, r *models.Routine, now time.Time) {
	// 重叠跳过：上次 Run 还在 pending/running → 记一条 skipped，不堆叠。
	var active int64
	s.db.WithContext(ctx).Model(&models.RoutineRun{}).
		Where("routine_id = ? AND status IN ?", r.ID, []models.RoutineRunStatus{models.RoutineRunPending, models.RoutineRunRunning}).
		Count(&active)
	if active > 0 {
		s.db.WithContext(ctx).Create(&models.RoutineRun{
			RoutineID: r.ID, UserID: r.OwnerID, Trigger: models.RoutineTriggerScheduled,
			Status: models.RoutineRunSkipped, OutputSummary: "上次运行未完成，本次跳过（重叠）",
		})
	} else {
		if _, err := s.dispatch.Dispatch(ctx, r, models.RoutineTriggerScheduled); err != nil {
			s.log.Error("routine dispatch failed", "routine_id", r.ID.String(), "error", err)
		}
	}
	s.advance(ctx, r, now)
}

// advance 推进 next_run（循环不补跑：从 now 算未来点）。处理 repeat / once 终结。
func (s *Scheduler) advance(ctx context.Context, r *models.Routine, now time.Time) {
	updates := map[string]any{}
	// repeat 计数。
	if r.RepeatTimes != nil {
		done := r.RepeatDone + 1
		updates["repeat_done"] = done
		if done >= *r.RepeatTimes {
			updates["state"] = models.RoutineStateCompleted
			updates["next_run_at"] = nil
			s.db.WithContext(ctx).Model(&models.Routine{}).Where("id = ?", r.ID).Updates(updates)
			return
		}
	}
	if r.ScheduleKind == models.ScheduleKindOnce {
		updates["state"] = models.RoutineStateCompleted
		updates["next_run_at"] = nil
		s.db.WithContext(ctx).Model(&models.Routine{}).Where("id = ?", r.ID).Updates(updates)
		return
	}
	sched, err := ParseSchedule(r.ScheduleKind, r.ScheduleExpr, r.Timezone)
	if err != nil {
		s.log.Error("routine schedule parse failed on advance", "routine_id", r.ID.String(), "error", err)
		updates["state"] = models.RoutineStatePaused
		s.db.WithContext(ctx).Model(&models.Routine{}).Where("id = ?", r.ID).Updates(updates)
		return
	}
	next := sched.NextRun(now)
	if next.IsZero() {
		updates["state"] = models.RoutineStateCompleted
		updates["next_run_at"] = nil
	} else {
		updates["next_run_at"] = next
	}
	s.db.WithContext(ctx).Model(&models.Routine{}).Where("id = ?", r.ID).Updates(updates)
}

// tickReconcile 把 running 的 agentic Run 从 agent_sessions 终态回写。
func (s *Scheduler) tickReconcile(ctx context.Context) {
	var runs []models.RoutineRun
	err := s.db.WithContext(ctx).
		Where("status IN ? AND session_id IS NOT NULL",
			[]models.RoutineRunStatus{models.RoutineRunPending, models.RoutineRunRunning}).
		Limit(100).Find(&runs).Error
	if err != nil {
		s.log.Error("routine reconcile query failed", "error", err)
		return
	}
	now := s.now()
	for i := range runs {
		run := &runs[i]
		status, terminal := s.sessionTerminalStatus(ctx, *run.SessionID)
		if terminal {
			FinalizeRun(s.db, run, run.RoutineID, status, "", "", now)
			continue
		}
		// 墙钟超时兜底。
		if run.StartedAt != nil && now.Sub(*run.StartedAt) > s.runTimeout {
			FinalizeRun(s.db, run, run.RoutineID, models.RoutineRunTimeout, "", "run exceeded wall-clock timeout", now)
		}
	}
}

// sessionTerminalStatus 读 agent_session 状态并映射到 RoutineRun 终态。
func (s *Scheduler) sessionTerminalStatus(ctx context.Context, sessionID uuid.UUID) (models.RoutineRunStatus, bool) {
	var sess models.AgentSession
	if err := s.db.WithContext(ctx).Select("status").First(&sess, "id = ?", sessionID).Error; err != nil {
		return "", false
	}
	switch sess.Status {
	case models.AgentStatusSuccess, models.AgentStatusRelayed:
		return models.RoutineRunSuccess, true
	case models.AgentStatusFailed:
		return models.RoutineRunFailed, true
	case models.AgentStatusCancelled:
		return models.RoutineRunFailed, true
	default:
		return "", false
	}
}
