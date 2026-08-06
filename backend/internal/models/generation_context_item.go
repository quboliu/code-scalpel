package models

import (
	"time"

	"github.com/google/uuid"
)

// GenerationContextItem stores evidence selected for a generation run.
type GenerationContextItem struct {
	ID              uuid.UUID     `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	GenerationRunID uuid.UUID     `gorm:"type:uuid;not null;index" json:"generation_run_id"`
	GenerationRun   GenerationRun `gorm:"foreignKey:GenerationRunID" json:"-"`
	SessionID       *uuid.UUID    `gorm:"type:uuid;index" json:"session_id,omitempty"`
	SourceType      string        `gorm:"size:32;not null;index" json:"source_type"`
	SourceKey       string        `gorm:"type:text;not null" json:"source_key"`
	Title           string        `gorm:"type:text" json:"title,omitempty"`
	Score           *float64      `gorm:"type:numeric(10,4)" json:"score,omitempty"`
	Payload         string        `gorm:"type:jsonb;not null;default:'{}'" json:"payload"`
	OrderNo         int           `gorm:"not null;default:0" json:"order_no"`
	CreatedAt       time.Time     `json:"created_at"`
}

// TableName returns the table name for GenerationContextItem.
func (GenerationContextItem) TableName() string {
	return "generation_context_items"
}
