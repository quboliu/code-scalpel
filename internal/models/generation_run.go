package models

import (
	"time"

	"github.com/google/uuid"
)

// GenerationRun records a single generation request lifecycle and provenance.
type GenerationRun struct {
	ID                uuid.UUID        `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID         uuid.UUID        `gorm:"type:uuid;not null;index" json:"project_id"`
	Project           Project          `gorm:"foreignKey:ProjectID" json:"-"`
	RequestedBy       uuid.UUID        `gorm:"type:uuid;not null;index" json:"requested_by"`
	Requester         User             `gorm:"foreignKey:RequestedBy" json:"-"`
	Mode              string           `gorm:"size:32;not null" json:"mode"`
	TargetKind        string           `gorm:"size:64;not null" json:"target_kind"`
	Status            string           `gorm:"size:32;not null;default:'pending';index" json:"status"`
	TemplateID        uuid.UUID        `gorm:"type:uuid;not null" json:"template_id"`
	Template          Template         `gorm:"foreignKey:TemplateID" json:"-"`
	TemplateVersionID uuid.UUID        `gorm:"type:uuid;not null" json:"template_version_id"`
	TemplateVersion   TemplateVersion  `gorm:"foreignKey:TemplateVersionID" json:"-"`
	SourceJobID       *uuid.UUID       `gorm:"type:uuid;index" json:"source_job_id,omitempty"`
	SourceJob         *Job             `gorm:"foreignKey:SourceJobID" json:"-"`
	SourceFingerprint string           `gorm:"size:128;not null" json:"source_fingerprint"`
	ModelProvider     string           `gorm:"size:64" json:"model_provider,omitempty"`
	ModelName         string           `gorm:"size:128" json:"model_name,omitempty"`
	OutputLanguage    string           `gorm:"size:16;not null;default:'zh'" json:"output_language"`
	RequestConfig     string           `gorm:"type:jsonb;not null;default:'{}'" json:"request_config"`
	ContextPlan       string           `gorm:"type:jsonb;not null;default:'{}'" json:"context_plan"`
	ErrorMessage      string           `gorm:"type:text" json:"error_message,omitempty"`
	StartedAt         *time.Time       `json:"started_at,omitempty"`
	CompletedAt       *time.Time       `json:"completed_at,omitempty"`
	CreatedAt         time.Time        `json:"created_at"`
	UpdatedAt         time.Time        `json:"updated_at"`
}

// TableName returns the table name for GenerationRun.
func (GenerationRun) TableName() string {
	return "generation_runs"
}
