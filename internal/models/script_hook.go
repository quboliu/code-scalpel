package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	ScriptVisibilityPrivate = "private"
	ScriptVisibilityPublic  = "public"
)

type Script struct {
	ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID      uuid.UUID  `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner        User       `gorm:"foreignKey:OwnerID" json:"-"`
	Name         string     `gorm:"size:255;not null" json:"name"`
	Description  string     `gorm:"type:text" json:"description,omitempty"`
	Visibility   string     `gorm:"size:16;not null;default:'private';index" json:"visibility"`
	ForkedFromID *uuid.UUID `gorm:"type:uuid;index" json:"forked_from_id,omitempty"`
	Recipe       string     `gorm:"type:jsonb;not null;default:'{}'" json:"recipe"`
	Enabled      bool       `gorm:"not null;default:true;index" json:"enabled"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

func (Script) TableName() string { return "scripts" }

type HookTarget string

const (
	HookTargetScript HookTarget = "script"
	HookTargetSkill  HookTarget = "skill"
)

type Hook struct {
	ID              uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner           User       `gorm:"foreignKey:OwnerID" json:"-"`
	EventType       string     `gorm:"size:96;not null;index:idx_hooks_event_enabled,priority:1" json:"event_type"`
	Filter          string     `gorm:"type:jsonb;not null;default:'{}'" json:"filter"`
	Target          HookTarget `gorm:"size:16;not null" json:"target"`
	TargetID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"target_id"`
	Enabled         bool       `gorm:"not null;default:true;index:idx_hooks_event_enabled,priority:2" json:"enabled"`
	LastTriggeredAt *time.Time `json:"last_triggered_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (Hook) TableName() string { return "hooks" }
