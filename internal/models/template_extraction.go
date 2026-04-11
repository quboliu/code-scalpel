package models

import (
	"time"

	"github.com/google/uuid"
)

// TemplateExtraction stores LLM extraction results from a document.
// Three extraction types: "structure" (heading skeleton), "format" (styling rules),
// "reasoning" (argument flow pattern).
type TemplateExtraction struct {
	ID               uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SourceTemplateID uuid.UUID  `gorm:"type:uuid;not null;index:idx_extraction_source" json:"source_template_id"`
	SourceVersionID  uuid.UUID  `gorm:"type:uuid;not null;index:idx_extraction_source" json:"source_version_id"`
	SourceArtifactID *uuid.UUID `gorm:"type:uuid" json:"source_artifact_id,omitempty"`

	ExtractionType string `gorm:"type:varchar(32);not null" json:"extraction_type"`
	// "structure" | "format" | "reasoning"

	Status string `gorm:"type:varchar(32);not null;default:'pending'" json:"status"`
	// "pending" | "processing" | "completed" | "failed"

	ExtractedContent *string `gorm:"type:jsonb" json:"extracted_content,omitempty"`
	EditedContent    *string `gorm:"type:jsonb" json:"edited_content,omitempty"`
	ExtractedMeta    string  `gorm:"type:jsonb;default:'{}'" json:"extracted_meta"`

	SavedAsVersionID *uuid.UUID `gorm:"type:uuid" json:"saved_as_version_id,omitempty"`

	ModelProvider string `gorm:"type:varchar(64)" json:"model_provider"`
	ModelName     string `gorm:"type:varchar(128)" json:"model_name"`

	CreatedBy uuid.UUID `gorm:"type:uuid;not null" json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the table name for TemplateExtraction.
func (TemplateExtraction) TableName() string {
	return "template_extractions"
}
