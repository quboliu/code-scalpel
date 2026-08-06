package models

import (
	"time"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
)

// Memory is the first-class persisted memory row (ADR 0022 §二-1).
type Memory struct {
	ID         uuid.UUID        `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Scope      string           `gorm:"size:16;not null;index:idx_memories_owner_scope,priority:2" json:"scope"`
	OwnerID    uuid.UUID        `gorm:"type:uuid;not null;index:idx_memories_owner_scope,priority:1" json:"owner_id"`
	ProjectID  *uuid.UUID       `gorm:"type:uuid;index:idx_memories_project" json:"project_id,omitempty"`
	Kind       string           `gorm:"size:32;not null;index:idx_memories_kind" json:"kind"`
	Title      string           `gorm:"type:text;not null" json:"title"`
	Content    string           `gorm:"type:text;not null" json:"content"`
	Source     string           `gorm:"size:16;not null;default:'auto';index:idx_memories_source" json:"source"`
	Embedding  *pgvector.Vector `gorm:"type:vector" json:"-"`
	Meta       string           `gorm:"type:jsonb;not null;default:'{}'" json:"meta"`
	LastUsedAt time.Time        `gorm:"not null" json:"last_used_at"`
	UseCount   int              `gorm:"not null;default:0" json:"use_count"`
	CreatedAt  time.Time        `json:"created_at"`
	UpdatedAt  time.Time        `json:"updated_at"`
}

func (Memory) TableName() string { return "memories" }
