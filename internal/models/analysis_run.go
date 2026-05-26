package models

import (
	"time"

	"github.com/google/uuid"
)

// AnalysisRunUpdateDecision records the v1.1 incremental analysis decision.
type AnalysisRunUpdateDecision string

const (
	AnalysisRunUpdateDecisionPending AnalysisRunUpdateDecision = "pending"
	AnalysisRunUpdateDecisionSkip    AnalysisRunUpdateDecision = "skip"
	AnalysisRunUpdateDecisionFull    AnalysisRunUpdateDecision = "full"
)

// AnalysisRunGraphWriteStatus records Neo4j write state for an analysis run.
type AnalysisRunGraphWriteStatus string

const (
	AnalysisRunGraphWriteStatusPending    AnalysisRunGraphWriteStatus = "pending"
	AnalysisRunGraphWriteStatusInProgress AnalysisRunGraphWriteStatus = "in_progress"
	AnalysisRunGraphWriteStatusCompleted  AnalysisRunGraphWriteStatus = "completed"
	AnalysisRunGraphWriteStatusFailed     AnalysisRunGraphWriteStatus = "failed"
)

// AnalysisRun is the Postgres-side state machine for one Worker analysis job.
type AnalysisRun struct {
	ID                  uuid.UUID                   `gorm:"column:id;type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID           uuid.UUID                   `gorm:"column:project_id;type:uuid;not null;index:idx_analysis_runs_project_id" json:"project_id"`
	Project             Project                     `gorm:"foreignKey:ProjectID" json:"-"`
	JobID               uuid.UUID                   `gorm:"column:job_id;type:uuid;not null;uniqueIndex:uq_analysis_runs_job_id;index:idx_analysis_runs_job_id" json:"job_id"`
	Job                 Job                         `gorm:"foreignKey:JobID" json:"-"`
	SourceVersion       string                      `gorm:"column:source_version;size:128;not null" json:"source_version"`
	UpdateDecision      AnalysisRunUpdateDecision   `gorm:"column:update_decision;size:16;not null;default:'pending'" json:"update_decision"`
	GraphWriteStatus    AnalysisRunGraphWriteStatus `gorm:"column:graph_write_status;size:16;not null;default:'pending';index:idx_analysis_runs_status" json:"graph_write_status"`
	StartedAt           time.Time                   `gorm:"column:started_at;not null;default:now()" json:"started_at"`
	CompletedAt         *time.Time                  `gorm:"column:completed_at" json:"completed_at,omitempty"`
	FingerprintsSavedAt *time.Time                  `gorm:"column:fingerprints_saved_at" json:"fingerprints_saved_at,omitempty"`
	ErrorMessage        string                      `gorm:"column:error_message;type:text" json:"error_message,omitempty"`
	CreatedAt           time.Time                   `gorm:"column:created_at;not null;default:now()" json:"created_at"`
	UpdatedAt           time.Time                   `gorm:"column:updated_at;not null;default:now()" json:"updated_at"`
}

func (AnalysisRun) TableName() string {
	return "analysis_runs"
}
