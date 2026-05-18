package models

import (
	"time"

	"github.com/google/uuid"
)

// DiagramIndexJobStatus tracks lifecycle of one indexer task.
type DiagramIndexJobStatus string

const (
	DiagramIndexJobPending    DiagramIndexJobStatus = "pending"
	DiagramIndexJobProcessing DiagramIndexJobStatus = "processing"
	DiagramIndexJobSuccess    DiagramIndexJobStatus = "success"
	DiagramIndexJobFailed     DiagramIndexJobStatus = "failed"
)

// DiagramIndexJob is a queued unit of work for the background Diagram Sets
// indexer. We keep this in its own table (rather than reusing models.Job)
// because Job.ProjectID is NOT NULL — diagram indexing has no project context.
// See docs/change/.../03-design-amendments.md §4.
type DiagramIndexJob struct {
	ID           uuid.UUID             `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DiagramID    uuid.UUID             `gorm:"type:uuid;not null;index:idx_diag_idx_jobs_diagram" json:"diagram_id"`
	Status       DiagramIndexJobStatus `gorm:"not null;size:20;default:'pending';index:idx_diag_idx_jobs_status_created" json:"status"`
	Attempts     int                   `gorm:"default:0" json:"attempts"`
	ErrorMessage string                `gorm:"type:text" json:"error_message,omitempty"`
	LockedAt     *time.Time            `gorm:"index" json:"-"`
	StartedAt    *time.Time            `json:"started_at,omitempty"`
	CompletedAt  *time.Time            `json:"completed_at,omitempty"`
	CreatedAt    time.Time             `gorm:"index:idx_diag_idx_jobs_status_created" json:"created_at"`
	UpdatedAt    time.Time             `json:"updated_at"`
}

func (DiagramIndexJob) TableName() string { return "diagram_index_jobs" }
