package models

import (
	"time"

	"github.com/google/uuid"
)

// GraphInsightSnapshot stores a versioned graph insights response for fast reuse.
type GraphInsightSnapshot struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_graph_insight_snapshots_project_version" json:"project_id"`
	Version   string    `gorm:"size:128;not null;uniqueIndex:idx_graph_insight_snapshots_project_version" json:"version"`
	Payload   string    `gorm:"type:text;not null" json:"payload"`
	BuiltAt   time.Time `json:"built_at"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the table name for GraphInsightSnapshot model.
func (GraphInsightSnapshot) TableName() string {
	return "graph_insight_snapshots"
}
