package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	CodeAnnotationStatusOpen     = "open"
	CodeAnnotationStatusResolved = "resolved"
)

type CodeAnnotation struct {
	ID               uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID        uuid.UUID      `gorm:"type:uuid;not null;index:idx_code_annotations_project_file,priority:1" json:"project_id"`
	Project          Project        `gorm:"foreignKey:ProjectID" json:"-"`
	FilePath         string         `gorm:"size:2048;not null;index:idx_code_annotations_project_file,priority:2" json:"file_path"`
	StartLine        int            `gorm:"not null" json:"start_line"`
	EndLine          int            `gorm:"not null" json:"end_line"`
	SelectedTextHash string         `gorm:"size:128" json:"selected_text_hash,omitempty"`
	BodyMarkdown     string         `gorm:"type:text;not null" json:"body_markdown"`
	Status           string         `gorm:"size:32;not null;default:'open';index" json:"status"`
	CreatedBy        uuid.UUID      `gorm:"type:uuid;not null;index" json:"created_by"`
	UpdatedBy        uuid.UUID      `gorm:"type:uuid;not null;index" json:"updated_by"`
	CreatedAt        time.Time      `json:"created_at"`
	UpdatedAt        time.Time      `json:"updated_at"`
	DeletedAt        gorm.DeletedAt `gorm:"index" json:"-"`
}

func (CodeAnnotation) TableName() string {
	return "code_annotations"
}
