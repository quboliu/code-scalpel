package events

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	TypeAnalysisCompleted     = "analysis.completed"
	TypeArtifactTrackFinished = "artifact.track_finished"
	TypeAssetPublished        = "asset.published"
	TypeRoutineRunFinished    = "routine.run_finished"

	NotifyChannel = "platform_events"
)

var ErrSubscriptionBusy = errors.New("event subscription is locked by another consumer")

type Event struct {
	ID        uint64         `json:"id,omitempty"`
	Type      string         `json:"type"`
	Payload   map[string]any `json:"payload,omitempty"`
	CreatedAt time.Time      `json:"created_at,omitempty"`
}

type Publisher interface {
	Publish(ctx context.Context, event Event) error
}

type Handler func(ctx context.Context, events []Event) error

type GormPublisher struct {
	db     *gorm.DB
	logger *slog.Logger
}

func NewPublisher(db *gorm.DB) *GormPublisher {
	return &GormPublisher{db: db, logger: slog.Default()}
}

func (p *GormPublisher) Publish(ctx context.Context, event Event) error {
	if p == nil || p.db == nil {
		return nil
	}
	if event.Type == "" {
		return errors.New("event type is required")
	}
	payload := event.Payload
	if payload == nil {
		payload = map[string]any{}
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal event payload: %w", err)
	}
	row := models.PlatformEvent{
		Type:      event.Type,
		Payload:   string(raw),
		CreatedAt: time.Now().UTC(),
	}
	if err := p.db.WithContext(ctx).Create(&row).Error; err != nil {
		return fmt.Errorf("append platform event: %w", err)
	}
	p.notify(ctx, event.Type)
	return nil
}

func (p *GormPublisher) notify(ctx context.Context, payload string) {
	if p.db.Dialector.Name() != "postgres" {
		return
	}
	sqlDB, err := p.db.DB()
	if err != nil {
		p.logger.Warn("platform event notify skipped: unwrap db failed", "error", err)
		return
	}
	if _, err := sqlDB.ExecContext(ctx, "SELECT pg_notify($1, $2)", NotifyChannel, payload); err != nil {
		p.logger.Warn("platform event notify failed", "error", err)
	}
}

type Consumer struct {
	db *gorm.DB
}

func NewConsumer(db *gorm.DB) *Consumer {
	return &Consumer{db: db}
}

func (c *Consumer) ConsumeBatch(ctx context.Context, subscriberID string, limit int, handler Handler) (int, error) {
	if c == nil || c.db == nil {
		return 0, errors.New("event consumer db is not configured")
	}
	if subscriberID == "" {
		return 0, errors.New("subscriber_id is required")
	}
	if handler == nil {
		return 0, errors.New("event handler is required")
	}
	if limit <= 0 {
		limit = 100
	}

	consumed := 0
	err := c.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "subscriber_id"}}, DoNothing: true}).
			Create(&models.EventSubscription{ID: uuid.New(), SubscriberID: subscriberID}).Error; err != nil {
			return err
		}

		var sub models.EventSubscription
		query := tx.Where("subscriber_id = ?", subscriberID)
		if tx.Dialector.Name() == "postgres" {
			query = query.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"})
		} else {
			query = query.Clauses(clause.Locking{Strength: "UPDATE"})
		}
		if err := query.First(&sub).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrSubscriptionBusy
			}
			return err
		}

		var rows []models.PlatformEvent
		if err := tx.Where("id > ?", sub.LastEventID).
			Order("id ASC").
			Limit(limit).
			Find(&rows).Error; err != nil {
			return err
		}
		if len(rows) == 0 {
			return nil
		}

		events, err := rowsToEvents(rows)
		if err != nil {
			return err
		}
		if err := handler(ctx, events); err != nil {
			return err
		}
		lastID := rows[len(rows)-1].ID
		now := time.Now().UTC()
		if err := tx.Model(&models.EventSubscription{}).
			Where("id = ?", sub.ID).
			Updates(map[string]any{"last_event_id": lastID, "last_claimed_at": now}).Error; err != nil {
			return err
		}
		consumed = len(rows)
		return nil
	})
	return consumed, err
}

func (c *Consumer) ResetCursor(ctx context.Context, subscriberID string, lastEventID uint64) error {
	if c == nil || c.db == nil {
		return errors.New("event consumer db is not configured")
	}
	return c.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "subscriber_id"}},
		DoUpdates: clause.Assignments(map[string]any{"last_event_id": lastEventID}),
	}).Create(&models.EventSubscription{
		ID:           uuid.New(),
		SubscriberID: subscriberID,
		LastEventID:  lastEventID,
	}).Error
}

func rowsToEvents(rows []models.PlatformEvent) ([]Event, error) {
	events := make([]Event, 0, len(rows))
	for _, row := range rows {
		payload := map[string]any{}
		if row.Payload != "" {
			if err := json.Unmarshal([]byte(row.Payload), &payload); err != nil {
				return nil, fmt.Errorf("parse platform event payload %d: %w", row.ID, err)
			}
		}
		events = append(events, Event{ID: row.ID, Type: row.Type, Payload: payload, CreatedAt: row.CreatedAt})
	}
	return events, nil
}

func Notify(ctx context.Context, db *sql.DB, payload string) {
	if db == nil {
		return
	}
	_, _ = db.ExecContext(ctx, "SELECT pg_notify($1, $2)", NotifyChannel, payload)
}

func PublishBestEffort(ctx context.Context, publisher Publisher, logger *slog.Logger, event Event) {
	if publisher == nil {
		return
	}
	if logger == nil {
		logger = slog.Default()
	}
	if err := publisher.Publish(ctx, event); err != nil {
		logger.Warn("platform event publish failed", "type", event.Type, "error", err)
	}
}
