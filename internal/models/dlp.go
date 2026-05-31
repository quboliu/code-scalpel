package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	DLPScanScopeDraft          = "draft"
	DLPScanScopeTemplateCreate = "template_create"
	DLPScanScopeWebSearchQuery = "web_search_query"

	DLPScanModeScan   = "scan"
	DLPScanModeRedact = "redact"

	DLPScanStatusCompleted = "completed"
	DLPScanStatusFailed    = "failed"
)

// DLPScanRun records one sensitive-data scan/redaction pass. It stores hashes
// and counts only; raw sensitive source text must not be stored here.
type DLPScanRun struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	DocumentID    *uuid.UUID `gorm:"type:uuid;index" json:"document_id,omitempty"`
	RevisionID    *uuid.UUID `gorm:"type:uuid;index" json:"revision_id,omitempty"`
	ProposalID    *uuid.UUID `gorm:"type:uuid;index" json:"proposal_id,omitempty"`
	PlanID        *uuid.UUID `gorm:"type:uuid;index" json:"plan_id,omitempty"`
	Scope         string     `gorm:"size:64;not null;index" json:"scope"`
	Mode          string     `gorm:"size:32;not null;index" json:"mode"`
	Status        string     `gorm:"size:32;not null;default:'completed';index" json:"status"`
	InputHash     string     `gorm:"size:128;not null" json:"input_hash"`
	RedactedHash  string     `gorm:"size:128" json:"redacted_hash,omitempty"`
	FindingsCount int        `gorm:"not null;default:0" json:"findings_count"`
	HighCount     int        `gorm:"not null;default:0" json:"high_count"`
	MediumCount   int        `gorm:"not null;default:0" json:"medium_count"`
	LowCount      int        `gorm:"not null;default:0" json:"low_count"`
	PolicyJSON    string     `gorm:"type:jsonb;not null;default:'{}'" json:"policy_json"`
	MetadataJSON  string     `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

func (DLPScanRun) TableName() string { return "dlp_scan_runs" }

// DLPFinding records a redaction finding without storing the original sensitive
// value. EvidenceHash is a one-way hash of the matched raw text for dedupe.
type DLPFinding struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ScanRunID       uuid.UUID `gorm:"type:uuid;not null;index" json:"scan_run_id"`
	UserID          uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	FindingType     string    `gorm:"size:80;not null;index" json:"finding_type"`
	Detector        string    `gorm:"size:120;not null;index" json:"detector"`
	Severity        string    `gorm:"size:32;not null;index" json:"severity"`
	Label           string    `gorm:"size:120;not null" json:"label"`
	StartOffset     int       `gorm:"not null;default:0" json:"start_offset"`
	EndOffset       int       `gorm:"not null;default:0" json:"end_offset"`
	LineNumber      int       `gorm:"not null;default:0" json:"line_number"`
	Replacement     string    `gorm:"size:160;not null" json:"replacement"`
	RedactedPreview string    `gorm:"type:text" json:"redacted_preview"`
	EvidenceHash    string    `gorm:"size:128;not null;index" json:"evidence_hash"`
	MetadataJSON    string    `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`
	CreatedAt       time.Time `json:"created_at"`
}

func (DLPFinding) TableName() string { return "dlp_findings" }
