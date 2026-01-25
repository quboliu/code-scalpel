package job

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrJobNotFound     = errors.New("job not found")
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to access this job")
)

// Service handles job business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new job service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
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
	if project.OwnerID != userID {
		return nil, ErrNotAuthorized
	}

	job := models.Job{
		ProjectID: projectID,
		Status:    models.JobStatusPending,
		Language:  req.Language,
	}

	if err := s.db.Create(&job).Error; err != nil {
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
	if job.Project.OwnerID != userID && job.Project.Visibility != models.VisibilityPublic {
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
	if project.OwnerID != userID && project.Visibility != models.VisibilityPublic {
		return nil, ErrNotAuthorized
	}

	var jobs []models.Job
	if err := s.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&jobs).Error; err != nil {
		return nil, err
	}

	return jobs, nil
}
