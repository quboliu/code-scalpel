package models

import (
	"time"

	"github.com/google/uuid"
)

// Template stores stable metadata for a reusable generation template.
type Template struct {
	ID              uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Kind            string            `gorm:"size:32;not null;index" json:"kind"`
	Engine          string            `gorm:"size:32;not null;index" json:"engine"`
	CategoryID      *uuid.UUID        `gorm:"type:uuid;index" json:"category_id,omitempty"`
	Category        *TemplateCategory `gorm:"foreignKey:CategoryID" json:"-"`
	OwnerID         *uuid.UUID        `gorm:"type:uuid" json:"owner_id,omitempty"`
	Owner           *User             `gorm:"foreignKey:OwnerID" json:"-"`
	Name            string            `gorm:"size:255;not null" json:"name"`
	Slug            string            `gorm:"size:255;not null;uniqueIndex" json:"slug"`
	Summary         string            `gorm:"type:text" json:"summary,omitempty"`
	Tags            string            `gorm:"type:jsonb;not null;default:'[]'" json:"tags"`
	Status          string            `gorm:"size:32;not null;default:'draft';index" json:"status"`
	Visibility      string            `gorm:"size:32;not null;default:'system';index" json:"visibility"`
	LatestVersionNo int               `gorm:"not null;default:0" json:"latest_version_no"`
	CreatedAt       time.Time         `json:"created_at"`
	UpdatedAt       time.Time         `json:"updated_at"`
}

// TableName returns the table name for Template.
func (Template) TableName() string {
	return "templates"
}
