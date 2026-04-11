package models

import (
	"time"

	"github.com/google/uuid"
)

// TemplateVersion stores an immutable revision of prompts, schema, and body.
type TemplateVersion struct {
	ID                uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TemplateID        uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_template_versions_template_version" json:"template_id"`
	Template          Template  `gorm:"foreignKey:TemplateID" json:"-"`
	VersionNo         int       `gorm:"not null;uniqueIndex:idx_template_versions_template_version" json:"version_no"`
	Title             string    `gorm:"size:255" json:"title,omitempty"`
	SystemPrompt      string    `gorm:"type:text;not null;default:''" json:"system_prompt"`
	InstructionPrompt string    `gorm:"type:text;not null;default:''" json:"instruction_prompt"`
	ContentSchema     string    `gorm:"type:jsonb;not null;default:'{}'" json:"content_schema"`
	TemplateBody      string    `gorm:"type:text;not null" json:"template_body"`
	ContentJSON       *string   `gorm:"type:jsonb" json:"content_json,omitempty"`
	ThemeConfig       string    `gorm:"type:jsonb;not null;default:'{}'" json:"theme_config"`
	ValidationRules   string    `gorm:"type:jsonb;not null;default:'{}'" json:"validation_rules"`
	IsDefault         bool      `gorm:"not null;default:false;index:idx_template_versions_default" json:"is_default"`
	CreatedBy         *uuid.UUID `gorm:"type:uuid" json:"created_by,omitempty"`
	Creator           *User     `gorm:"foreignKey:CreatedBy" json:"-"`
	CreatedAt         time.Time `json:"created_at"`
}

// TableName returns the table name for TemplateVersion.
func (TemplateVersion) TableName() string {
	return "template_versions"
}
