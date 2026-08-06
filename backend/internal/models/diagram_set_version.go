package models

import (
	"time"

	"github.com/google/uuid"
)

// DiagramSetVersion stores an immutable revision of a DiagramSet's source +
// rendering params. Mirrors the schema of the legacy TemplateVersion model so
// the templates → diagram-sets fusion (task 202605182307) preserves every
// feature (param panel `theme_config.params`, system / instruction prompts for
// LLM extraction, content schema for structured templates, etc.).
//
// Identity: (DiagramSetID, VersionNo) is unique.
type DiagramSetVersion struct {
	ID                uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DiagramSetID      uuid.UUID  `gorm:"type:uuid;not null;uniqueIndex:idx_dsv_set_version" json:"diagram_set_id"`
	DiagramSet        DiagramSet `gorm:"foreignKey:DiagramSetID" json:"-"`
	VersionNo         int        `gorm:"not null;uniqueIndex:idx_dsv_set_version" json:"version_no"`
	Title             string     `gorm:"size:255" json:"title,omitempty"`
	SystemPrompt      string     `gorm:"type:text;not null;default:''" json:"system_prompt"`
	InstructionPrompt string     `gorm:"type:text;not null;default:''" json:"instruction_prompt"`
	ContentSchema     string     `gorm:"type:jsonb;not null;default:'{}'" json:"content_schema"`
	TemplateBody      string     `gorm:"type:text;not null" json:"template_body"`
	ContentJSON       *string    `gorm:"type:jsonb" json:"content_json,omitempty"`
	ThemeConfig       string     `gorm:"type:jsonb;not null;default:'{}'" json:"theme_config"`
	ValidationRules   string     `gorm:"type:jsonb;not null;default:'{}'" json:"validation_rules"`
	IR                *string    `gorm:"type:jsonb" json:"ir,omitempty"`
	IsDefault         bool       `gorm:"not null;default:false;index:idx_dsv_default" json:"is_default"`
	CreatedBy         *uuid.UUID `gorm:"type:uuid" json:"created_by,omitempty"`
	Creator           *User      `gorm:"foreignKey:CreatedBy" json:"-"`
	CreatedAt         time.Time  `json:"created_at"`
}

func (DiagramSetVersion) TableName() string {
	return "diagram_set_versions"
}
