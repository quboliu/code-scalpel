package models

import (
	"time"

	"github.com/google/uuid"
)

// CodesetTemplate represents a many-to-many binding between a project (codeset)
// and a diagram template. Users add templates to their codeset workspace.
type CodesetTemplate struct {
	ID         uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID  uuid.UUID `gorm:"type:uuid;not null;index:idx_codeset_template,unique" json:"project_id"`
	TemplateID uuid.UUID `gorm:"type:uuid;not null;index:idx_codeset_template,unique" json:"template_id"`
	VersionID  *uuid.UUID `gorm:"type:uuid" json:"version_id,omitempty"`
	UserID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	BindingType    string     `gorm:"type:varchar(32);default:'manual'" json:"binding_type"`
	Description    string     `gorm:"type:text;default:''" json:"description"`
	Tags           string     `gorm:"type:jsonb;default:'[]'" json:"tags"`
	RelevanceScore *float64   `gorm:"type:numeric(5,2)" json:"relevance_score,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`

	// Relations (for preload)
	Project  *Project         `gorm:"foreignKey:ProjectID" json:"-"`
	Template *Template        `gorm:"foreignKey:TemplateID" json:"-"`
	Version  *TemplateVersion `gorm:"foreignKey:VersionID" json:"-"`
}

func (CodesetTemplate) TableName() string {
	return "codeset_templates"
}
