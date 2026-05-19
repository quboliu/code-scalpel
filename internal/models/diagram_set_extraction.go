package models

import (
	"time"

	"github.com/google/uuid"
)

// DiagramSetExtraction stores LLM extraction results targeting a DiagramSet
// version. Mirrors the legacy TemplateExtraction model (task 202605182307).
//
// Three extraction types: "structure" (heading skeleton), "format" (styling
// rules), "reasoning" (argument flow pattern).
type DiagramSetExtraction struct {
	ID                         uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SourceDiagramSetID         uuid.UUID  `gorm:"type:uuid;not null;index:idx_dse_source" json:"source_diagram_set_id"`
	SourceDiagramSetVersionID  uuid.UUID  `gorm:"type:uuid;not null;index:idx_dse_source" json:"source_diagram_set_version_id"`
	SourceArtifactID           *uuid.UUID `gorm:"type:uuid" json:"source_artifact_id,omitempty"`

	ExtractionType string `gorm:"type:varchar(32);not null" json:"extraction_type"`
	Status         string `gorm:"type:varchar(32);not null;default:'pending'" json:"status"`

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

func (DiagramSetExtraction) TableName() string {
	return "diagram_set_extractions"
}
