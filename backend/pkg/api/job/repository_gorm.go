package job

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// GetProjectByID returns the project identified by projectID.
func (r *gormRepository) GetProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

// FindActiveJob returns the most recently created job for projectID matching
// language, jobType and one of statuses.
func (r *gormRepository) FindActiveJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType, statuses []models.JobStatus) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND language = ? AND job_type = ? AND status IN ?", projectID, language, jobType, statuses).
		Order("created_at DESC").
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}

// FindLatestSuccessfulJob returns the most recently completed successful job
// for projectID/language/jobType that carries a non-empty commit hash.
func (r *gormRepository) FindLatestSuccessfulJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND language = ? AND job_type = ? AND status = ? AND commit_hash <> ''",
			projectID, language, jobType, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}

// CreateJob persists a new job row.
func (r *gormRepository) CreateJob(ctx context.Context, job *models.Job) error {
	return r.db.WithContext(ctx).Create(job).Error
}

// GetJobByID returns the job identified by jobID with its Project
// association preloaded.
func (r *gormRepository) GetJobByID(ctx context.Context, jobID uuid.UUID) (*models.Job, error) {
	var job models.Job
	if err := r.db.WithContext(ctx).Preload("Project").First(&job, "id = ?", jobID).Error; err != nil {
		return nil, err
	}
	return &job, nil
}

// ListJobsByProject returns all jobs for projectID ordered by created_at
// DESC.
func (r *gormRepository) ListJobsByProject(ctx context.Context, projectID uuid.UUID) ([]models.Job, error) {
	var jobs []models.Job
	if err := r.db.WithContext(ctx).Where("project_id = ?", projectID).Order("created_at DESC").Find(&jobs).Error; err != nil {
		return nil, err
	}
	return jobs, nil
}

// NotifyJobReady wakes up workers waiting for jobs in the given language via
// LISTEN/NOTIFY. Best-effort: failures are logged by queue.Queue, not
// returned.
func (r *gormRepository) NotifyJobReady(ctx context.Context, language string) {
	queue.New(r.db).NotifyJobReady(ctx, language)
}
