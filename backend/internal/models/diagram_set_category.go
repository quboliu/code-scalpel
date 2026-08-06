package models

import (
	"time"

	"github.com/google/uuid"
)

// DiagramSetCategory groups diagram sets into browsable categories.
//
// task 202605200006: renamed from TemplateCategory after the templates system
// was retired. The backing table (diagram_set_categories) is referenced by
// diagram_sets.category_id.
type DiagramSetCategory struct {
	ID        uuid.UUID           `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Kind      string              `gorm:"size:32;not null;index" json:"kind"`
	Name      string              `gorm:"size:255;not null" json:"name"`
	Slug      string              `gorm:"size:255;not null;uniqueIndex" json:"slug"`
	ParentID  *uuid.UUID          `gorm:"type:uuid;index" json:"parent_id,omitempty"`
	Parent    *DiagramSetCategory `gorm:"foreignKey:ParentID" json:"-"`
	SortOrder int                 `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt time.Time           `json:"created_at"`
	UpdatedAt time.Time           `json:"updated_at"`
}

// TableName returns the table name for DiagramSetCategory.
func (DiagramSetCategory) TableName() string {
	return "diagram_set_categories"
}
