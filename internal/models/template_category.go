package models

import (
	"time"

	"github.com/google/uuid"
)

// TemplateCategory groups templates into browsable document/diagram categories.
type TemplateCategory struct {
	ID        uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Kind      string            `gorm:"size:32;not null;index" json:"kind"`
	Name      string            `gorm:"size:255;not null" json:"name"`
	Slug      string            `gorm:"size:255;not null;uniqueIndex" json:"slug"`
	ParentID  *uuid.UUID        `gorm:"type:uuid;index" json:"parent_id,omitempty"`
	Parent    *TemplateCategory `gorm:"foreignKey:ParentID" json:"-"`
	SortOrder int               `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt time.Time         `json:"created_at"`
	UpdatedAt time.Time         `json:"updated_at"`
}

// TableName returns the table name for TemplateCategory.
func (TemplateCategory) TableName() string {
	return "template_categories"
}
