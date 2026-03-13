package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ProfileUpload stores metadata and parsed results for an uploaded pprof profile.
type ProfileUpload struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID uuid.UUID      `gorm:"type:uuid;not null;index" json:"project_id"`
	Project   Project        `gorm:"foreignKey:ProjectID" json:"-"`
	Name      string         `gorm:"not null;size:255" json:"name"`
	Type      string         `gorm:"not null;size:32" json:"type"`       // cpu, heap, goroutine, allocs, etc.
	Samples   int64          `gorm:"default:0" json:"samples"`           // total sample count
	Duration  int64          `gorm:"default:0" json:"duration"`          // profile duration in nanoseconds
	Hotspots  string         `gorm:"type:text" json:"hotspots"`          // JSON array of hotspot entries
	CreatedAt time.Time      `json:"created_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the table name for ProfileUpload model.
func (ProfileUpload) TableName() string {
	return "profile_uploads"
}
