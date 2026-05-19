package models

import (
	"time"

	"github.com/google/uuid"
)

// GenerationRun records a single generation request lifecycle and provenance.
//
// task 202605191058: TemplateID / TemplateVersionID renamed to
// DiagramSetID / DiagramSetVersionID (templates → diagram-sets fusion finalization).
// ReferenceDocumentIDs added for D3: documents are attached as prompt context
// rather than acting as prompt templates themselves.
type GenerationRun struct {
	ID                    uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID             uuid.UUID         `gorm:"type:uuid;not null;index" json:"project_id"`
	Project               Project           `gorm:"foreignKey:ProjectID" json:"-"`
	RequestedBy           uuid.UUID         `gorm:"type:uuid;not null;index" json:"requested_by"`
	Requester             User              `gorm:"foreignKey:RequestedBy" json:"-"`
	Mode                  string            `gorm:"size:32;not null" json:"mode"`
	TargetKind            string            `gorm:"size:64;not null" json:"target_kind"`
	Status                string            `gorm:"size:32;not null;default:'pending';index" json:"status"`
	DiagramSetID          uuid.UUID         `gorm:"type:uuid;not null;column:diagram_set_id" json:"diagram_set_id"`
	DiagramSet            DiagramSet        `gorm:"foreignKey:DiagramSetID" json:"-"`
	DiagramSetVersionID   uuid.UUID         `gorm:"type:uuid;not null;column:diagram_set_version_id" json:"diagram_set_version_id"`
	DiagramSetVersion     DiagramSetVersion `gorm:"foreignKey:DiagramSetVersionID" json:"-"`
	ReferenceDocumentIDs  string            `gorm:"type:jsonb;not null;default:'[]';column:reference_document_ids" json:"reference_document_ids"`
	SourceJobID           *uuid.UUID        `gorm:"type:uuid;index" json:"source_job_id,omitempty"`
	SourceJob             *Job              `gorm:"foreignKey:SourceJobID" json:"-"`
	SourceFingerprint     string            `gorm:"size:128;not null" json:"source_fingerprint"`
	ModelProvider         string            `gorm:"size:64" json:"model_provider,omitempty"`
	ModelName             string            `gorm:"size:128" json:"model_name,omitempty"`
	OutputLanguage        string            `gorm:"size:16;not null;default:'zh'" json:"output_language"`
	RequestConfig         string            `gorm:"type:jsonb;not null;default:'{}'" json:"request_config"`
	ContextPlan           string            `gorm:"type:jsonb;not null;default:'{}'" json:"context_plan"`
	ErrorMessage          string            `gorm:"type:text" json:"error_message,omitempty"`
	StartedAt             *time.Time        `json:"started_at,omitempty"`
	CompletedAt           *time.Time        `json:"completed_at,omitempty"`
	CreatedAt             time.Time         `json:"created_at"`
	UpdatedAt             time.Time         `json:"updated_at"`
}

// TableName returns the table name for GenerationRun.
func (GenerationRun) TableName() string {
	return "generation_runs"
}
