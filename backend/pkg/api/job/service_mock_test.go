package job

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// mockJobRepository is a hand-written stub implementing Repository. Unlike
// service_test.go (which exercises Service against a real SQLite-backed
// GormRepository), this mock lets each test control exactly what the
// persistence layer returns without touching a database. Fields default to
// gorm.ErrRecordNotFound for "nothing found" lookups, mirroring what GORM's
// First() returns on a miss, since Service relies on errors.Is(err,
// gorm.ErrRecordNotFound) to distinguish "not found" from other failures.
type mockJobRepository struct {
	project    *models.Project
	projectErr error

	activeJob    *models.Job
	activeJobErr error

	latestSuccessJob    *models.Job
	latestSuccessJobErr error

	createJobErr error
	createdJobs  []models.Job

	job    *models.Job
	jobErr error

	jobs    []models.Job
	jobsErr error

	notifiedLanguages []string
}

func newMockJobRepository() *mockJobRepository {
	return &mockJobRepository{
		activeJobErr:        gorm.ErrRecordNotFound,
		latestSuccessJobErr: gorm.ErrRecordNotFound,
		jobErr:              gorm.ErrRecordNotFound,
	}
}

func (m *mockJobRepository) GetProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	if m.projectErr != nil {
		return nil, m.projectErr
	}
	return m.project, nil
}

func (m *mockJobRepository) FindActiveJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType, statuses []models.JobStatus) (*models.Job, error) {
	if m.activeJobErr != nil {
		return nil, m.activeJobErr
	}
	return m.activeJob, nil
}

func (m *mockJobRepository) FindLatestSuccessfulJob(ctx context.Context, projectID uuid.UUID, language string, jobType models.JobType) (*models.Job, error) {
	if m.latestSuccessJobErr != nil {
		return nil, m.latestSuccessJobErr
	}
	return m.latestSuccessJob, nil
}

func (m *mockJobRepository) CreateJob(ctx context.Context, job *models.Job) error {
	if m.createJobErr != nil {
		return m.createJobErr
	}
	if job.ID == uuid.Nil {
		job.ID = uuid.New()
	}
	m.createdJobs = append(m.createdJobs, *job)
	return nil
}

func (m *mockJobRepository) GetJobByID(ctx context.Context, jobID uuid.UUID) (*models.Job, error) {
	if m.jobErr != nil {
		return nil, m.jobErr
	}
	return m.job, nil
}

func (m *mockJobRepository) ListJobsByProject(ctx context.Context, projectID uuid.UUID) ([]models.Job, error) {
	if m.jobsErr != nil {
		return nil, m.jobsErr
	}
	return m.jobs, nil
}

func (m *mockJobRepository) NotifyJobReady(ctx context.Context, language string) {
	m.notifiedLanguages = append(m.notifiedLanguages, language)
}

func TestCreate_Success(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockJobRepository()
	repo.project = &models.Project{
		ID:         projectID,
		OwnerID:    ownerID,
		SourceType: models.SourceTypeGitURL,
		Visibility: models.VisibilityPrivate,
	}
	svc := NewService(repo, nil)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go"})

	require.NoError(t, err)
	require.NotNil(t, job)
	assert.Equal(t, projectID, job.ProjectID)
	assert.Equal(t, models.JobStatusPending, job.Status)
	assert.Equal(t, models.JobTypeCodeAnalysis, job.JobType)
	assert.Equal(t, models.JobQueueLaneInteractive, job.QueueLane)
	assert.NotEqual(t, uuid.Nil, job.ID)
	require.Len(t, repo.createdJobs, 1)
	assert.Equal(t, []string{"go"}, repo.notifiedLanguages)
}

func TestCreate_ActiveJobConflict(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockJobRepository()
	repo.project = &models.Project{
		ID:         projectID,
		OwnerID:    ownerID,
		SourceType: models.SourceTypeGitURL,
	}
	existing := models.Job{
		ID:        uuid.New(),
		ProjectID: projectID,
		Status:    models.JobStatusProcessing,
		Language:  "go",
	}
	repo.activeJob = &existing
	repo.activeJobErr = nil // simulate GORM First() finding a row: err == nil
	svc := NewService(repo, nil)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go"})

	assert.Nil(t, job)
	var conflictErr *ActiveJobConflictError
	require.ErrorAs(t, err, &conflictErr)
	assert.Equal(t, existing.ID, conflictErr.ExistingJob.ID)
	assert.ErrorIs(t, err, ErrActiveJobConflict)
	assert.Empty(t, repo.createdJobs)
	assert.Empty(t, repo.notifiedLanguages)
}

func TestCreate_SourceUnchanged(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockJobRepository()
	repo.project = &models.Project{
		ID:         projectID,
		OwnerID:    ownerID,
		SourceType: models.SourceTypeZipUpload,
	}
	lastSuccess := models.Job{
		ID:         uuid.New(),
		ProjectID:  projectID,
		CommitHash: "etag-1:42",
		Status:     models.JobStatusSuccess,
	}
	repo.latestSuccessJob = &lastSuccess
	repo.latestSuccessJobErr = nil
	source := &fakeSourceArchive{fingerprint: "etag-1:42"}
	svc := NewService(repo, source)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go"})

	assert.Nil(t, job)
	var unchangedErr *SourceUnchangedError
	require.ErrorAs(t, err, &unchangedErr)
	assert.Equal(t, "etag-1:42", unchangedErr.CurrentSourceID)
	require.NotNil(t, unchangedErr.LastSuccessful)
	assert.Equal(t, lastSuccess.ID, unchangedErr.LastSuccessful.ID)
	assert.ErrorIs(t, err, ErrSourceUnchanged)
	assert.Empty(t, repo.createdJobs)
}

func TestGetByID_Success(t *testing.T) {
	ownerID := uuid.New()
	jobID := uuid.New()
	repo := newMockJobRepository()
	repo.job = &models.Job{
		ID: jobID,
		Project: models.Project{
			OwnerID:    ownerID,
			Visibility: models.VisibilityPrivate,
		},
	}
	repo.jobErr = nil
	svc := NewService(repo, nil)

	job, err := svc.GetByID(jobID, ownerID)

	require.NoError(t, err)
	require.NotNil(t, job)
	assert.Equal(t, jobID, job.ID)
}

func TestGetByID_NotFound(t *testing.T) {
	repo := newMockJobRepository() // jobErr defaults to gorm.ErrRecordNotFound
	svc := NewService(repo, nil)

	job, err := svc.GetByID(uuid.New(), uuid.New())

	assert.Nil(t, job)
	assert.ErrorIs(t, err, ErrJobNotFound)
}

func TestListByProject_Success(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockJobRepository()
	repo.project = &models.Project{
		ID:         projectID,
		OwnerID:    ownerID,
		Visibility: models.VisibilityPrivate,
	}
	repo.jobs = []models.Job{
		{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusSuccess},
		{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusPending},
	}
	svc := NewService(repo, nil)

	jobs, err := svc.ListByProject(projectID, ownerID)

	require.NoError(t, err)
	assert.Len(t, jobs, 2)
}
