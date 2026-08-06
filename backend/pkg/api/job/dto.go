// Package job provides job management handlers and services.
package job

import "github.com/quboliu/code-scalpel/backend/internal/models"

// AnalysisOptions holds optional analysis configuration.
type AnalysisOptions struct {
	Algorithm    string `json:"algorithm,omitempty"` // cha, rta, static, vta
	FilterStdlib bool   `json:"filter_stdlib,omitempty"`
}

// CreateJobRequest represents a request to create an analysis job.
type CreateJobRequest struct {
	Language string           `json:"language" binding:"required,oneof=go java python c cpp rust typescript polyglot"`
	Force    bool             `json:"force"`
	Options  *AnalysisOptions `json:"options,omitempty"`
}

// JobResponse represents a job in API responses.
type JobResponse struct {
	ID              string  `json:"id"`
	ProjectID       string  `json:"project_id"`
	Status          string  `json:"status"`
	JobType         string  `json:"job_type"`
	Language        string  `json:"language"`
	CommitHash      string  `json:"commit_hash,omitempty"`
	AnalyzerVersion string  `json:"analyzer_version,omitempty"`
	Progress        int     `json:"progress"`
	ErrorMessage    string  `json:"error_message,omitempty"`
	Attempts        int     `json:"attempts"`
	StartedAt       *string `json:"started_at,omitempty"`
	CompletedAt     *string `json:"completed_at,omitempty"`
	CreatedAt       string  `json:"created_at"`
}

// JobListResponse represents a list of jobs.
type JobListResponse struct {
	Jobs  []JobResponse `json:"jobs"`
	Total int64         `json:"total"`
}

// ActiveJobConflictResponse represents a conflict response when an active job
// already exists for the same project and language.
type ActiveJobConflictResponse struct {
	Error       string      `json:"error"`
	ExistingJob JobResponse `json:"existing_job"`
}

// SourceUnchangedConflictResponse represents a conflict response when the
// uploaded source archive matches the last successful analysis input.
type SourceUnchangedConflictResponse struct {
	Error           string       `json:"error"`
	ErrorCode       string       `json:"error_code"`
	Message         string       `json:"message"`
	CurrentSourceID string       `json:"current_source_id"`
	LastSuccessful  *JobResponse `json:"last_successful_job,omitempty"`
}

// ToResponse converts a Job model to a JobResponse.
func ToResponse(j *models.Job) JobResponse {
	resp := JobResponse{
		ID:              j.ID.String(),
		ProjectID:       j.ProjectID.String(),
		Status:          string(j.Status),
		JobType:         string(j.JobType),
		Language:        j.Language,
		CommitHash:      j.CommitHash,
		AnalyzerVersion: j.AnalyzerVersion,
		Progress:        j.Progress,
		ErrorMessage:    j.ErrorMessage,
		Attempts:        j.Attempts,
		CreatedAt:       j.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}

	if j.StartedAt != nil {
		s := j.StartedAt.Format("2006-01-02T15:04:05Z")
		resp.StartedAt = &s
	}
	if j.CompletedAt != nil {
		s := j.CompletedAt.Format("2006-01-02T15:04:05Z")
		resp.CompletedAt = &s
	}

	return resp
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
