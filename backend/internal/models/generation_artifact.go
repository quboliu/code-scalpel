package models

import (
	"time"

	"github.com/google/uuid"
)

// GenerationArtifact stores generated output and revision lineage.
type GenerationArtifact struct {
	ID               uuid.UUID           `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	GenerationRunID  uuid.UUID           `gorm:"type:uuid;not null;index" json:"generation_run_id"`
	GenerationRun    GenerationRun       `gorm:"foreignKey:GenerationRunID" json:"-"`
	SessionID        *uuid.UUID          `gorm:"type:uuid;index" json:"session_id,omitempty"`
	ProjectID        uuid.UUID           `gorm:"type:uuid;not null;index" json:"project_id"`
	Project          Project             `gorm:"foreignKey:ProjectID" json:"-"`
	ArtifactType     string              `gorm:"size:32;not null" json:"artifact_type"`
	Engine           string              `gorm:"size:32;not null;index" json:"engine"`
	Title            string              `gorm:"size:255;not null" json:"title"`
	Summary          string              `gorm:"type:text" json:"summary,omitempty"`
	Status           string              `gorm:"size:32;not null;default:'draft'" json:"status"`
	ObjectKey        string              `gorm:"type:text" json:"object_key,omitempty"`
	InlineContent    string              `gorm:"type:text" json:"inline_content,omitempty"`
	RenderedMeta     string              `gorm:"type:jsonb;not null;default:'{}'" json:"rendered_meta"`
	PreviewText      string              `gorm:"type:text" json:"preview_text,omitempty"`
	VersionNo        int                 `gorm:"not null;default:1" json:"version_no"`
	ParentArtifactID *uuid.UUID          `gorm:"type:uuid;index" json:"parent_artifact_id,omitempty"`
	ParentArtifact   *GenerationArtifact `gorm:"foreignKey:ParentArtifactID" json:"-"`
	CreatedBy        uuid.UUID           `gorm:"type:uuid;not null" json:"created_by"`
	Creator          User                `gorm:"foreignKey:CreatedBy" json:"-"`
	CreatedAt        time.Time           `json:"created_at"`
	UpdatedAt        time.Time           `json:"updated_at"`
}

// TableName returns the table name for GenerationArtifact.
func (GenerationArtifact) TableName() string {
	return "generation_artifacts"
}
