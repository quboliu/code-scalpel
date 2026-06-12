package models

import (
	"time"

	"github.com/google/uuid"
)

type PlatformEvent struct {
	ID        uint64    `gorm:"primaryKey;autoIncrement" json:"id"`
	Type      string    `gorm:"size:96;not null;index" json:"type"`
	Payload   string    `gorm:"type:jsonb;not null;default:'{}'" json:"payload"`
	CreatedAt time.Time `gorm:"not null;index" json:"created_at"`
}

func (PlatformEvent) TableName() string { return "platform_events" }

type EventSubscription struct {
	ID            uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SubscriberID  string    `gorm:"size:128;not null;uniqueIndex" json:"subscriber_id"`
	LastEventID   uint64    `gorm:"not null;default:0;index" json:"last_event_id"`
	LastClaimedAt time.Time `json:"last_claimed_at"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (EventSubscription) TableName() string { return "event_subscriptions" }
