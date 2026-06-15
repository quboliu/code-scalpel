package models

import (
	"time"

	"github.com/google/uuid"
)

// GraphMapEntityInsight stores a generated explanation for a clicked map entity.
// The identity includes context_hash so a changed graph/file context produces a
// fresh explanation while repeated clicks reuse the same row.
type GraphMapEntityInsight struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	ProjectID    uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_graph_map_entity_insights_unique,priority:1;index" json:"project_id"`
	EntityKind   string    `gorm:"size:32;not null;uniqueIndex:idx_graph_map_entity_insights_unique,priority:2" json:"entity_kind"`
	EntityKey    string    `gorm:"size:1024;not null;uniqueIndex:idx_graph_map_entity_insights_unique,priority:3" json:"entity_key"`
	ContextHash  string    `gorm:"size:64;not null;uniqueIndex:idx_graph_map_entity_insights_unique,priority:4" json:"context_hash"`
	Title        string    `gorm:"size:512" json:"title,omitempty"`
	ContextJSON  string    `gorm:"type:text;not null" json:"-"`
	Answer       string    `gorm:"type:text;not null" json:"answer"`
	Source       string    `gorm:"size:32;not null" json:"source"`
	ModelName    string    `gorm:"size:128" json:"model_name,omitempty"`
	ErrorMessage string    `gorm:"type:text" json:"error_message,omitempty"`
	GeneratedAt  time.Time `json:"generated_at"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (GraphMapEntityInsight) TableName() string {
	return "graph_map_entity_insights"
}
