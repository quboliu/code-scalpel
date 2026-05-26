package models

import (
	"time"

	"github.com/google/uuid"
)

// ProjectFileFingerprint stores the file-level content hash baseline.
type ProjectFileFingerprint struct {
	ID              int64     `gorm:"column:id;primaryKey;autoIncrement" json:"id"`
	ProjectID       uuid.UUID `gorm:"column:project_id;type:uuid;not null;uniqueIndex:uq_fingerprint_project_file,priority:1;index:idx_fingerprints_project" json:"project_id"`
	Project         Project   `gorm:"foreignKey:ProjectID" json:"-"`
	FilePath        string    `gorm:"column:file_path;type:text;not null;uniqueIndex:uq_fingerprint_project_file,priority:2" json:"file_path"`
	Language        string    `gorm:"column:language;size:20;not null" json:"language"`
	ContentHash     string    `gorm:"column:content_hash;type:char(64);not null" json:"content_hash"`
	LastSeenAt      time.Time `gorm:"column:last_seen_at;not null;default:now();index:idx_fingerprints_project_last_seen,priority:2" json:"last_seen_at"`
	LastAnalyzedAt  time.Time `gorm:"column:last_analyzed_at;not null" json:"last_analyzed_at"`
	LastAnalyzedRun uuid.UUID `gorm:"column:last_analyzed_run;type:uuid;not null;index:idx_fingerprints_run" json:"last_analyzed_run"`
	SchemaVersion   int       `gorm:"column:schema_version;not null;default:1" json:"schema_version"`
	CreatedAt       time.Time `gorm:"column:created_at;not null;default:now()" json:"created_at"`
	UpdatedAt       time.Time `gorm:"column:updated_at;not null;default:now()" json:"updated_at"`
}

func (ProjectFileFingerprint) TableName() string {
	return "project_file_fingerprints"
}
