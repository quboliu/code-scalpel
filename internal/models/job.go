package models

import (
	"time"

	"github.com/google/uuid"
)

// JobStatus represents the status of an analysis job.
type JobStatus string

const (
	JobStatusPending    JobStatus = "pending"
	JobStatusProcessing JobStatus = "processing"
	JobStatusSuccess    JobStatus = "success"
	JobStatusFailed     JobStatus = "failed"
	JobStatusTimeout    JobStatus = "timeout"
)

// JobType distinguishes which background processor should pick up a job. The
// existing code-analysis pipeline keeps the default so unmigrated rows continue
// to flow through `pkg/worker`; new domains (diagram indexing, etc.) get their
// own type and are dispatched by separate goroutines / services.
//
// Lower-priority types should set Priority to a higher integer (see PriorityDefault).
type JobType string

const (
	JobTypeCodeAnalysis    JobType = "code_analysis"
	JobTypeDiagramSetIndex JobType = "diagramset_index"
	JobTypeArtifactEnrich  JobType = "artifact.enrich"
	JobTypeArtifactLexicon JobType = "artifact.lexicon"
	JobTypeArtifactProfile JobType = "artifact.profile"
	JobTypeArtifactDiagram JobType = "artifact.diagram"
	JobTypeHookExecute     JobType = "hook.execute"
)

// Job queue priority. Lower integer = higher priority. The indexer goroutine
// orders by (priority ASC, created_at ASC), so backfill / re-index jobs that
// must not steal capacity from interactive analysis should use a higher number.
const (
	PriorityDefault         = 5
	PriorityDiagramSetIndex = 9
	PriorityArtifact        = 8
	PriorityHookExecute     = 7
)

// Job represents an analysis job for a project.
type Job struct {
	ID              uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID       uuid.UUID  `gorm:"type:uuid;not null;index" json:"project_id"`
	Project         Project    `gorm:"foreignKey:ProjectID" json:"-"`
	Status          JobStatus  `gorm:"not null;size:20;default:'pending';index" json:"status"`
	JobType         JobType    `gorm:"not null;size:32;default:'code_analysis';index:idx_jobs_type_status_priority,priority:1" json:"job_type"`
	Priority        int        `gorm:"not null;default:5;index:idx_jobs_type_status_priority,priority:3" json:"priority"`
	Language        string     `gorm:"not null;size:20" json:"language"`
	CommitHash      string     `gorm:"size:64" json:"commit_hash,omitempty"`
	AnalyzerVersion string     `gorm:"size:32" json:"analyzer_version,omitempty"`
	Progress        int        `gorm:"default:0" json:"progress"`
	Options         string     `gorm:"type:text" json:"options,omitempty"`
	ErrorMessage    string     `gorm:"type:text" json:"error_message,omitempty"`
	Attempts        int        `gorm:"default:0" json:"attempts"`
	LockedAt        *time.Time `gorm:"index" json:"-"`
	StartedAt       *time.Time `json:"started_at,omitempty"`
	CompletedAt     *time.Time `json:"completed_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// TableName returns the table name for Job model.
func (Job) TableName() string {
	return "jobs"
}

// IsTerminal returns true if the job is in a terminal state.
func (j *Job) IsTerminal() bool {
	return j.Status == JobStatusSuccess || j.Status == JobStatusFailed || j.Status == JobStatusTimeout
}

// IsPending returns true if the job is waiting to be processed.
func (j *Job) IsPending() bool {
	return j.Status == JobStatusPending
}

// IsProcessing returns true if the job is currently being processed.
func (j *Job) IsProcessing() bool {
	return j.Status == JobStatusProcessing
}
