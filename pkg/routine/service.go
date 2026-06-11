package routine

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/forkguard"
)

// 配额 / 熔断默认值（ADR 0017 决策八）。
const (
	MinIntervalAgentic     = time.Hour       // agentic 例程最小触发间隔
	MinIntervalHandler     = 5 * time.Minute // handler 例程最小触发间隔
	MaxActiveRoutines      = 20              // 每用户活跃例程上限
	MaxConsecutiveFailures = 3               // 连续失败熔断阈值
	OnceGraceWindow        = 120 * time.Second
)

// 领域错误。
var (
	ErrNotFound          = errors.New("routine not found")
	ErrForbidden         = errors.New("routine not owned by user")
	ErrQuotaExceeded     = errors.New("active routine quota exceeded")
	ErrIntervalTooFast   = errors.New("schedule interval below minimum for kind")
	ErrUnknownHandler    = errors.New("unknown handler_key")
	ErrForkAlreadyExists = errors.New("routine fork already exists")
)

// Dispatcher 把一次 Run 派活到执行后端（agentic→agent_session / handler→jobs）。
// 由 S1 调度/执行层实现并注入；S0 允许 nil（仅 CRUD）。
type Dispatcher interface {
	Dispatch(ctx context.Context, r *models.Routine, trigger models.RoutineRunTrigger) (*models.RoutineRun, error)
}

// Service 是例程的领域服务——API 与 Cody 工具共用的单一入口。
// 所有方法 owner-scoped：以传入 userID 为属主校验，天然挡 IDOR（ADR 0017 决策五）。
type Service struct {
	db       *gorm.DB
	handlers *HandlerRegistry
	dispatch Dispatcher
	now      func() time.Time
}

// NewService 创建领域服务。dispatch 可为 nil（纯 CRUD 场景）。
func NewService(db *gorm.DB, handlers *HandlerRegistry, dispatch Dispatcher) *Service {
	return &Service{db: db, handlers: handlers, dispatch: dispatch, now: time.Now}
}

// SetDispatcher 在 wiring 完成后注入执行后端（解决调度器与 service 的循环依赖）。
func (s *Service) SetDispatcher(d Dispatcher) { s.dispatch = d }

// ListHandlers 返回可选的预制 handler 描述（供 UI / Cody 挑选 handler 内核）。
func (s *Service) ListHandlers() []HandlerSpec {
	if s.handlers == nil {
		return nil
	}
	return s.handlers.Specs()
}

// CreateInput 是创建/草案一条例程的入参。
type CreateInput struct {
	Name            string
	Description     string
	Origin          models.RoutineOrigin
	Kind            models.RoutineKind
	Prompt          string
	Skills          []string
	HandlerKey      string
	Params          map[string]any
	EnabledToolsets []string
	ProjectID       *uuid.UUID
	ScheduleKind    models.RoutineScheduleKind
	ScheduleExpr    string
	Timezone        string
	RepeatTimes     *int
}

// Create 校验配额/调度/内核合法性，计算首个 next_run，落库为 enabled 例程。
func (s *Service) Create(ctx context.Context, ownerID uuid.UUID, in CreateInput) (*models.Routine, error) {
	if err := s.validateKernel(in.Kind, in.HandlerKey); err != nil {
		return nil, err
	}
	sched, err := s.validateSchedule(in.Kind, in.ScheduleKind, in.ScheduleExpr, in.Timezone)
	if err != nil {
		return nil, err
	}
	// 活跃配额。
	if err := s.checkActiveQuota(ctx, ownerID); err != nil {
		return nil, err
	}

	tz := in.Timezone
	if tz == "" {
		tz = "UTC"
	}
	r := &models.Routine{
		OwnerID:         ownerID,
		Name:            in.Name,
		Description:     in.Description,
		Origin:          in.Origin,
		Visibility:      models.RoutineVisibilityPrivate,
		Kind:            in.Kind,
		Prompt:          in.Prompt,
		Skills:          encodeJSON(in.Skills),
		HandlerKey:      in.HandlerKey,
		Params:          encodeJSON(in.Params),
		EnabledToolsets: encodeJSON(in.EnabledToolsets),
		SideEffectLevel: models.SideEffectLevelA,
		ProjectID:       in.ProjectID,
		ScheduleKind:    in.ScheduleKind,
		ScheduleExpr:    in.ScheduleExpr,
		Timezone:        tz,
		RepeatTimes:     in.RepeatTimes,
		State:           models.RoutineStateEnabled,
	}
	next := sched.NextRun(s.now())
	if !next.IsZero() {
		r.NextRunAt = &next
	} else if in.ScheduleKind == models.ScheduleKindOnce {
		return nil, fmt.Errorf("once schedule %q is in the past", in.ScheduleExpr)
	}
	if err := s.db.WithContext(ctx).Create(r).Error; err != nil {
		return nil, err
	}
	return r, nil
}

// Get 取一条 owner 自己的例程（或 public 预制）。
func (s *Service) Get(ctx context.Context, userID, id uuid.UUID) (*models.Routine, error) {
	var r models.Routine
	if err := s.db.WithContext(ctx).First(&r, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if r.OwnerID != userID && r.Visibility != models.RoutineVisibilityPublic {
		return nil, ErrForbidden
	}
	return &r, nil
}

// List 返回 owner 自己的全部例程（按创建时间倒序）。
func (s *Service) List(ctx context.Context, userID uuid.UUID) ([]models.Routine, error) {
	var rs []models.Routine
	err := s.db.WithContext(ctx).Where("owner_id = ?", userID).Order("created_at DESC").Find(&rs).Error
	return rs, err
}

// UpdateInput 是部分更新（nil 字段不动）。
type UpdateInput struct {
	Name         *string
	Description  *string
	Prompt       *string
	Skills       *[]string
	Params       *map[string]any
	ScheduleKind *models.RoutineScheduleKind
	ScheduleExpr *string
	Timezone     *string
	RepeatTimes  *int
}

// Update 改一条 owner 自己的例程；改了调度则重算 next_run。
func (s *Service) Update(ctx context.Context, userID, id uuid.UUID, in UpdateInput) (*models.Routine, error) {
	r, err := s.ownedRoutine(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if in.Name != nil {
		r.Name = *in.Name
	}
	if in.Description != nil {
		r.Description = *in.Description
	}
	if in.Prompt != nil {
		r.Prompt = *in.Prompt
	}
	if in.Skills != nil {
		r.Skills = encodeJSON(*in.Skills)
	}
	if in.Params != nil {
		r.Params = encodeJSON(*in.Params)
	}
	scheduleChanged := false
	if in.ScheduleKind != nil {
		r.ScheduleKind = *in.ScheduleKind
		scheduleChanged = true
	}
	if in.ScheduleExpr != nil {
		r.ScheduleExpr = *in.ScheduleExpr
		scheduleChanged = true
	}
	if in.Timezone != nil {
		r.Timezone = *in.Timezone
		scheduleChanged = true
	}
	if in.RepeatTimes != nil {
		r.RepeatTimes = in.RepeatTimes
	}
	if scheduleChanged {
		sched, err := s.validateSchedule(r.Kind, r.ScheduleKind, r.ScheduleExpr, r.Timezone)
		if err != nil {
			return nil, err
		}
		next := sched.NextRun(s.now())
		if next.IsZero() {
			r.NextRunAt = nil
		} else {
			r.NextRunAt = &next
		}
	}
	if err := s.db.WithContext(ctx).Save(r).Error; err != nil {
		return nil, err
	}
	return r, nil
}

// SetState 启停一条例程（pause/resume）。resume 时重算 next_run。
func (s *Service) SetState(ctx context.Context, userID, id uuid.UUID, state models.RoutineState) (*models.Routine, error) {
	r, err := s.ownedRoutine(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if state == models.RoutineStateEnabled && r.State != models.RoutineStateEnabled {
		if err := s.checkActiveQuota(ctx, userID); err != nil {
			return nil, err
		}
		sched, err := s.validateSchedule(r.Kind, r.ScheduleKind, r.ScheduleExpr, r.Timezone)
		if err != nil {
			return nil, err
		}
		next := sched.NextRun(s.now())
		if !next.IsZero() {
			r.NextRunAt = &next
		}
		r.ConsecutiveFailures = 0 // resume 清熔断计数
	}
	r.State = state
	if err := s.db.WithContext(ctx).Save(r).Error; err != nil {
		return nil, err
	}
	return r, nil
}

// Delete 删一条 owner 自己的例程。
func (s *Service) Delete(ctx context.Context, userID, id uuid.UUID) error {
	r, err := s.ownedRoutine(ctx, userID, id)
	if err != nil {
		return err
	}
	return s.db.WithContext(ctx).Delete(r).Error
}

// Fork 把一条 public 预制（或他人 public）例程复刻成 userID 名下的 private 副本（ADR 0013 fork 语义）。
func (s *Service) Fork(ctx context.Context, userID, id uuid.UUID) (*models.Routine, error) {
	var src models.Routine
	if err := s.db.WithContext(ctx).
		First(&src, "id = ? AND visibility = ?", id, models.RoutineVisibilityPublic).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	existingID, err := forkguard.ExistingActiveForkID(s.db.WithContext(ctx), forkguard.Options{
		Table: "routines",
	}, userID, id)
	if err != nil {
		return nil, err
	}
	if existingID != nil {
		return nil, fmt.Errorf("%w: existing fork %s", ErrForkAlreadyExists, existingID.String())
	}

	dup := src
	dup.ID = uuid.Nil
	dup.OwnerID = userID
	dup.Origin = models.RoutineOriginUser
	dup.Visibility = models.RoutineVisibilityPrivate
	dup.ForkedFromID = &src.ID
	dup.State = models.RoutineStatePaused
	dup.ConsecutiveFailures = 0
	dup.LastRunAt = nil
	dup.NextRunAt = nil
	dup.CreatedAt = time.Time{}
	dup.UpdatedAt = time.Time{}
	if err := s.db.WithContext(ctx).Create(&dup).Error; err != nil {
		return nil, err
	}
	return &dup, nil
}

// TriggerNow 立即手动触发一次 Run（不影响调度的 next_run）。
func (s *Service) TriggerNow(ctx context.Context, userID, id uuid.UUID) (*models.RoutineRun, error) {
	r, err := s.ownedRoutine(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if s.dispatch == nil {
		return nil, errors.New("routine dispatcher not wired")
	}
	return s.dispatch.Dispatch(ctx, r, models.RoutineTriggerManual)
}

// ListRuns 返回一条 owner 例程的运行历史。
func (s *Service) ListRuns(ctx context.Context, userID, routineID uuid.UUID, limit int) ([]models.RoutineRun, error) {
	if _, err := s.ownedRoutine(ctx, userID, routineID); err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var runs []models.RoutineRun
	err := s.db.WithContext(ctx).Where("routine_id = ?", routineID).
		Order("created_at DESC").Limit(limit).Find(&runs).Error
	return runs, err
}

// RunWithRoutine 是一条 Run 附带其来源例程信息（供监控页「任务来源」双显双筛）。
type RunWithRoutine struct {
	models.RoutineRun
	RoutineName   string               `json:"routine_name"`
	RoutineOrigin models.RoutineOrigin `json:"routine_origin"`
	RoutineKind   models.RoutineKind   `json:"routine_kind"`
}

// ListRecentRuns 返回 owner 跨全部例程的最近运行（监控页 /tasks/all 第 6 源）。
func (s *Service) ListRecentRuns(ctx context.Context, userID uuid.UUID, limit int) ([]RunWithRoutine, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var out []RunWithRoutine
	err := s.db.WithContext(ctx).
		Table("routine_runs").
		Select("routine_runs.*, routines.name AS routine_name, routines.origin AS routine_origin, routines.kind AS routine_kind").
		Joins("JOIN routines ON routines.id = routine_runs.routine_id").
		Where("routine_runs.user_id = ?", userID).
		Order("routine_runs.created_at DESC").Limit(limit).Scan(&out).Error
	return out, err
}

// --- 内部 ---

func (s *Service) ownedRoutine(ctx context.Context, userID, id uuid.UUID) (*models.Routine, error) {
	var r models.Routine
	if err := s.db.WithContext(ctx).First(&r, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if r.OwnerID != userID {
		return nil, ErrForbidden
	}
	return &r, nil
}

func (s *Service) validateKernel(kind models.RoutineKind, handlerKey string) error {
	switch kind {
	case models.RoutineKindAgentic:
		return nil
	case models.RoutineKindHandler:
		if s.handlers == nil {
			return ErrUnknownHandler
		}
		if _, ok := s.handlers.Get(handlerKey); !ok {
			return fmt.Errorf("%w: %s", ErrUnknownHandler, handlerKey)
		}
		return nil
	default:
		return fmt.Errorf("unknown routine kind: %s", kind)
	}
}

func (s *Service) validateSchedule(kind models.RoutineKind, sk models.RoutineScheduleKind, expr, tz string) (*Schedule, error) {
	sched, err := ParseSchedule(sk, expr, tz)
	if err != nil {
		return nil, err
	}
	minGap := MinIntervalHandler
	if kind == models.RoutineKindAgentic {
		minGap = MinIntervalAgentic
	}
	if sched.IsRecurring() {
		gap := sched.minGap(s.now())
		if gap > 0 && gap < minGap {
			return nil, fmt.Errorf("%w: %s gap %s < min %s", ErrIntervalTooFast, kind, gap, minGap)
		}
	}
	return sched, nil
}

func (s *Service) checkActiveQuota(ctx context.Context, userID uuid.UUID) error {
	var count int64
	if err := s.db.WithContext(ctx).Model(&models.Routine{}).
		Where("owner_id = ? AND state = ?", userID, models.RoutineStateEnabled).
		Count(&count).Error; err != nil {
		return err
	}
	if count >= MaxActiveRoutines {
		return fmt.Errorf("%w: %d/%d", ErrQuotaExceeded, count, MaxActiveRoutines)
	}
	return nil
}

// minGap 采样循环类调度的前几个触发点，返回最小间隔（用于 min-interval 校验）。
func (sch *Schedule) minGap(from time.Time) time.Duration {
	if sch.Kind == models.ScheduleKindInterval {
		return sch.interval
	}
	// 从首个触发点开始测「相邻触发」间隔，跳过 from→首发 的半截间隔。
	t := sch.NextRun(from)
	if t.IsZero() {
		return 0
	}
	var min time.Duration
	for i := 0; i < 6; i++ {
		n := sch.NextRun(t)
		if n.IsZero() {
			break
		}
		gap := n.Sub(t)
		if min == 0 || gap < min {
			min = gap
		}
		t = n
	}
	return min
}
