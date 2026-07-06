package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Visibility defines project visibility levels.
type Visibility string

const (
	VisibilityPublic  Visibility = "public"
	VisibilityPrivate Visibility = "private"
)

// SourceType defines the source type of a project.
type SourceType string

const (
	SourceTypeGitURL    SourceType = "git_url"
	SourceTypeZipUpload SourceType = "zip_upload"
)

// Project represents a code analysis project.
type Project struct {
	ID                          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID                     uuid.UUID      `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner                       User           `gorm:"foreignKey:OwnerID" json:"-"`
	Name                        string         `gorm:"not null;size:255" json:"name"`
	Description                 string         `gorm:"type:text" json:"description"`
	Visibility                  Visibility     `gorm:"not null;size:20;default:'private'" json:"visibility"`
	SourceType                  SourceType     `gorm:"not null;size:20" json:"source_type"`
	SourceURL                   string         `gorm:"type:text" json:"source_url,omitempty"`
	Language                    string         `gorm:"size:20" json:"language,omitempty"` // auto-detected or user-specified
	LatestSuccessfulRunID       *uuid.UUID     `gorm:"column:latest_successful_run_id;type:uuid" json:"latest_successful_run_id,omitempty"`
	LatestSuccessfulCompletedAt *time.Time     `gorm:"column:latest_successful_completed_at" json:"latest_successful_completed_at,omitempty"`
	CreatedAt                   time.Time      `json:"created_at"`
	UpdatedAt                   time.Time      `json:"updated_at"`
	DeletedAt                   gorm.DeletedAt `gorm:"index" json:"-"`

	// Associations
	Jobs []Job `gorm:"foreignKey:ProjectID" json:"-"`
}

// TableName returns the table name for Project model.
func (Project) TableName() string {
	return "projects"
}

// IsPublic returns true if the project is publicly visible.
func (p *Project) IsPublic() bool {
	return p.Visibility == VisibilityPublic
}
