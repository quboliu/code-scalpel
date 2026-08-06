package models

import (
	"time"

	"github.com/google/uuid"
)

// GenerationFeedback stores user quality feedback for generated artifacts.
type GenerationFeedback struct {
	ID              uuid.UUID          `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	GenerationRunID uuid.UUID          `gorm:"type:uuid;not null;index" json:"generation_run_id"`
	GenerationRun   GenerationRun      `gorm:"foreignKey:GenerationRunID" json:"-"`
	SessionID       *uuid.UUID         `gorm:"type:uuid;index" json:"session_id,omitempty"`
	ArtifactID      uuid.UUID          `gorm:"type:uuid;not null;index" json:"artifact_id"`
	Artifact        GenerationArtifact `gorm:"foreignKey:ArtifactID" json:"-"`
	UserID          uuid.UUID          `gorm:"type:uuid;not null" json:"user_id"`
	User            User               `gorm:"foreignKey:UserID" json:"-"`
	Rating          *int               `json:"rating,omitempty"`
	FeedbackType    string             `gorm:"size:32;not null" json:"feedback_type"`
	Comment         string             `gorm:"type:text" json:"comment,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
}

// TableName returns the table name for GenerationFeedback.
func (GenerationFeedback) TableName() string {
	return "generation_feedback"
}
