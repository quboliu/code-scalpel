package models

import (
	"time"

	"github.com/google/uuid"
)

// RuntimeConfig stores operator-managed service configuration. Values are JSON
// documents; secrets are intentionally never returned by API handlers without
// masking.
type RuntimeConfig struct {
	Key       string     `gorm:"size:96;primaryKey" json:"key"`
	Value     string     `gorm:"type:jsonb;not null;default:'{}'" json:"value"`
	UpdatedBy *uuid.UUID `gorm:"type:uuid;index" json:"updated_by,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt time.Time  `json:"updated_at"`
}

func (RuntimeConfig) TableName() string { return "runtime_configs" }
