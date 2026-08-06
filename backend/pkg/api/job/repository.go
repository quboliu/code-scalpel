package job

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations Service needs, decoupling
// job business logic from the concrete GORM/database driver. Errors are
// passed through unwrapped from the underlying store (e.g. callers still
// match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound)).
type Repository interface {
	// GetProjectByID returns the project identified by projectID.
	GetProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// FindActiveJob returns the most recently created job for projectID
	// matching language, jobType and one of statuses.
	FindActiveJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType, statuses []models.JobStatus) (*models.Job, error)

	// FindLatestSuccessfulJob returns the most recently completed successful
	// job for projectID/language/jobType that carries a non-empty commit
	// hash.
	FindLatestSuccessfulJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType) (*models.Job, error)

	// CreateJob persists a new job row.
	CreateJob(ctx context.Context, job *models.Job) error

	// GetJobByID returns the job identified by jobID with its Project
	// association preloaded.
	GetJobByID(ctx context.Context, jobID uuid.UUID) (*models.Job, error)

	// ListJobsByProject returns all jobs for projectID ordered by
	// created_at DESC.
	ListJobsByProject(ctx context.Context, projectID uuid.UUID) ([]models.Job, error)

	// NotifyJobReady wakes up workers waiting for jobs in the given
	// language via LISTEN/NOTIFY. Best-effort: failures are logged by the
	// implementation, not returned.
	NotifyJobReady(ctx context.Context, language string)
}
