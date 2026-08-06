package hooks

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

const (
	DefaultMaxHooksPerOwnerPerEvent = 10
	DefaultMinTriggerInterval       = time.Minute
)

type DispatcherConfig struct {
	MaxHooksPerOwnerPerEvent int
	MinTriggerInterval       time.Duration
	Logger                   *slog.Logger
}

type Dispatcher struct {
	db     *gorm.DB
	cfg    DispatcherConfig
	logger *slog.Logger
}

func NewDispatcher(db *gorm.DB, cfg DispatcherConfig) *Dispatcher {
	if cfg.MaxHooksPerOwnerPerEvent <= 0 {
		cfg.MaxHooksPerOwnerPerEvent = DefaultMaxHooksPerOwnerPerEvent
	}
	if cfg.MinTriggerInterval <= 0 {
		cfg.MinTriggerInterval = DefaultMinTriggerInterval
	}
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}
	return &Dispatcher{db: db, cfg: cfg, logger: logger}
}

func (d *Dispatcher) HandleEvents(ctx context.Context, batch []events.Event) error {
	for _, event := range batch {
		if err := d.dispatchOne(ctx, event); err != nil {
			return err
		}
	}
	return nil
}

func (d *Dispatcher) dispatchOne(ctx context.Context, event events.Event) error {
	var hooks []models.Hook
	if err := d.db.WithContext(ctx).
		Where("enabled = ? AND event_type = ?", true, event.Type).
		Order("owner_id ASC, created_at ASC").
		Find(&hooks).Error; err != nil {
		return err
	}
	projectID, ok := projectIDFromPayload(event.Payload)
	if !ok {
		d.logger.Warn("hook dispatch skipped: event payload has no project_id", "event_id", event.ID, "event_type", event.Type)
		return nil
	}
	now := time.Now().UTC()
	ownerCounts := map[uuid.UUID]int{}
	for i := range hooks {
		hook := hooks[i]
		if !filterMatches(hook.Filter, event.Payload) {
			continue
		}
		if hook.LastTriggeredAt != nil && now.Sub(*hook.LastTriggeredAt) < d.cfg.MinTriggerInterval {
			continue
		}
		if ownerCounts[hook.OwnerID] >= d.cfg.MaxHooksPerOwnerPerEvent {
			continue
		}
		if err := d.enqueue(ctx, hook, event, projectID, now); err != nil {
			return err
		}
		ownerCounts[hook.OwnerID]++
	}
	return nil
}

func (d *Dispatcher) enqueue(ctx context.Context, hook models.Hook, event events.Event, projectID uuid.UUID, now time.Time) error {
	options, err := json.Marshal(ExecutePayload{
		HookID: hook.ID, EventID: event.ID, OwnerID: hook.OwnerID,
		Target: hook.Target, TargetID: hook.TargetID, EventType: event.Type, EventPayload: event.Payload,
	})
	if err != nil {
		return err
	}
	return d.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		job := models.Job{
			ID:        uuid.New(),
			ProjectID: projectID,
			Status:    models.JobStatusPending,
			JobType:   models.JobTypeHookExecute,
			Priority:  models.PriorityHookExecute,
			Language:  "system",
			Options:   string(options),
		}
		if err := tx.Create(&job).Error; err != nil {
			return err
		}
		return tx.Model(&models.Hook{}).
			Where("id = ?", hook.ID).
			Update("last_triggered_at", now).Error
	})
}

func filterMatches(filterRaw string, payload map[string]any) bool {
	if filterRaw == "" || filterRaw == "{}" {
		return true
	}
	var filter map[string]any
	if err := json.Unmarshal([]byte(filterRaw), &filter); err != nil {
		return false
	}
	for k, want := range filter {
		got, ok := payload[k]
		if !ok {
			return false
		}
		if fmt.Sprint(got) != fmt.Sprint(want) {
			return false
		}
	}
	return true
}

func projectIDFromPayload(payload map[string]any) (uuid.UUID, bool) {
	if payload == nil {
		return uuid.Nil, false
	}
	raw, ok := payload["project_id"]
	if !ok {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(fmt.Sprint(raw))
	if err != nil || id == uuid.Nil {
		return uuid.Nil, false
	}
	return id, true
}

var ErrInvalidHookPayload = errors.New("invalid hook execute payload")

type ExecutePayload struct {
	HookID       uuid.UUID         `json:"hook_id"`
	EventID      uint64            `json:"event_id"`
	OwnerID      uuid.UUID         `json:"owner_id"`
	Target       models.HookTarget `json:"target"`
	TargetID     uuid.UUID         `json:"target_id"`
	EventType    string            `json:"event_type"`
	EventPayload map[string]any    `json:"event_payload"`
}

func ParseExecutePayload(raw string) (ExecutePayload, error) {
	var payload ExecutePayload
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return payload, err
	}
	if payload.HookID == uuid.Nil || payload.OwnerID == uuid.Nil || payload.TargetID == uuid.Nil || payload.EventID == 0 {
		return payload, ErrInvalidHookPayload
	}
	return payload, nil
}
