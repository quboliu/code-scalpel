package job

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
)

var (
	ErrJobNotFound       = errors.New("job not found")
	ErrProjectNotFound   = errors.New("project not found")
	ErrNotAuthorized     = errors.New("not authorized to access this job")
	ErrActiveJobConflict = errors.New("active job already exists for this project and language")
	ErrSourceUnchanged   = errors.New("source archive has not changed since the last successful analysis")
)

// ActiveJobConflictError is returned when a project already has an active job
// for the requested language.
type ActiveJobConflictError struct {
	ExistingJob models.Job
}

// Error returns the conflict error string.
func (e *ActiveJobConflictError) Error() string {
	return ErrActiveJobConflict.Error()
}

// Unwrap exposes the sentinel conflict error for errors.Is checks.
func (e *ActiveJobConflictError) Unwrap() error {
	return ErrActiveJobConflict
}

// SourceUnchangedError is returned when the current source archive matches the
// source fingerprint from the last successful analysis.
type SourceUnchangedError struct {
	CurrentSourceID string
	LastSuccessful  *models.Job
}

// Error returns the conflict error string.
func (e *SourceUnchangedError) Error() string {
	return ErrSourceUnchanged.Error()
}

// Unwrap exposes the sentinel conflict error for errors.Is checks.
func (e *SourceUnchangedError) Unwrap() error {
	return ErrSourceUnchanged
}

// Service handles job business logic.
type Service struct {
	db            *gorm.DB
	sourceArchive SourceArchiveFingerprinter
}

// NewService creates a new job service.
func NewService(db *gorm.DB, sourceArchive SourceArchiveFingerprinter) *Service {
	return &Service{db: db, sourceArchive: sourceArchive}
}

// Create creates a new analysis job for a project.
func (s *Service) Create(projectID, userID uuid.UUID, req CreateJobRequest) (*models.Job, error) {
	// Verify project exists and user has access
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Only owner can create jobs
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}

	var existingJob models.Job
	err := s.db.
		Where("project_id = ? AND language = ? AND job_type = ? AND status IN ?", projectID, req.Language, models.JobTypeCodeAnalysis, []models.JobStatus{
			models.JobStatusPending,
			models.JobStatusProcessing,
		}).
		Order("created_at DESC").
		First(&existingJob).Error
	if err == nil {
		return nil, &ActiveJobConflictError{ExistingJob: existingJob}
	}
	// 上方已 return err==nil 分支，此处 err 必非 nil，原 err != nil 守卫恒真（govet nilness）。
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	sourceFingerprint := ""
	if project.SourceType == models.SourceTypeZipUpload && s.sourceArchive != nil {
		fingerprint, err := s.sourceArchive.CurrentFingerprint(context.Background(), projectID)
		if err != nil {
			return nil, err
		}
		sourceFingerprint = fingerprint

		if !req.Force {
			latestSuccess, err := s.latestSuccessfulJob(projectID, req.Language)
			if err != nil {
				return nil, err
			}
			if latestSuccess != nil && latestSuccess.CommitHash != "" && latestSuccess.CommitHash == sourceFingerprint {
				return nil, &SourceUnchangedError{
					CurrentSourceID: sourceFingerprint,
					LastSuccessful:  latestSuccess,
				}
			}
		}
	}

	optionsJSON := ""
	if req.Options != nil {
		if b, err := json.Marshal(req.Options); err == nil {
			optionsJSON = string(b)
		}
	}

	job := models.Job{
		ProjectID:  projectID,
		Status:     models.JobStatusPending,
		JobType:    models.JobTypeCodeAnalysis,
		Priority:   models.PriorityDefault,
		QueueLane:  models.JobQueueLaneInteractive,
		Language:   req.Language,
		CommitHash: sourceFingerprint,
		Options:    optionsJSON,
	}

	if err := s.db.Create(&job).Error; err != nil {
		return nil, err
	}

	// 通知 Worker 有新任务可处理（LISTEN/NOTIFY 事件驱动）
	q := queue.New(s.db)
	q.NotifyJobReady(context.Background(), req.Language)

	return &job, nil
}

func (s *Service) latestSuccessfulJob(projectID uuid.UUID, language string) (*models.Job, error) {
	var job models.Job
	err := s.db.
		Where("project_id = ? AND language = ? AND job_type = ? AND status = ? AND commit_hash <> ''",
			projectID, language, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		First(&job).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &job, nil
}

// GetByID retrieves a job by ID.
func (s *Service) GetByID(jobID, userID uuid.UUID) (*models.Job, error) {
	var job models.Job
	if err := s.db.Preload("Project").First(&job, "id = ?", jobID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrJobNotFound
		}
		return nil, err
	}

	// Check access: user must be owner or project must be public
	if !assets.CanRead(userID, job.Project.OwnerID, job.Project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}

	return &job, nil
}

// ListByProject retrieves all jobs for a project.
func (s *Service) ListByProject(projectID, userID uuid.UUID) ([]models.Job, error) {
	// Verify project access
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check access
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}

	var jobs []models.Job
	if err := s.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&jobs).Error; err != nil {
		return nil, err
	}

	return jobs, nil
}
