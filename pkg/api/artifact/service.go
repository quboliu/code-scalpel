package artifact

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrArtifactNotFound        = errors.New("artifact not found")
	ErrArtifactProjectNotFound = errors.New("project not found")
	ErrArtifactNotAuthorized   = errors.New("not authorized to access this artifact")
)

// ListArtifactsFilter contains supported list filters.
type ListArtifactsFilter struct {
	Page     int
	PageSize int
}

// Service handles artifact read access.
type Service struct {
	db *gorm.DB
}

// NewService creates a new artifact service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ListArtifacts lists project artifacts visible to the current user.
func (s *Service) ListArtifacts(projectID, userID uuid.UUID, filter ListArtifactsFilter) ([]models.GenerationArtifact, int64, error) {
	project, err := s.findProjectForRead(projectID, userID)
	if err != nil {
		return nil, 0, err
	}

	query := s.db.Model(&models.GenerationArtifact{}).
		Where("project_id = ?", project.ID)

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var artifacts []models.GenerationArtifact
	offset := (filter.Page - 1) * filter.PageSize
	if err := query.
		Preload("GenerationRun").
		Preload("GenerationRun.Template").
		Preload("GenerationRun.TemplateVersion").
		Order("created_at DESC").
		Offset(offset).
		Limit(filter.PageSize).
		Find(&artifacts).Error; err != nil {
		return nil, 0, err
	}

	return artifacts, total, nil
}

// GetArtifact returns a single artifact if visible to the current user.
func (s *Service) GetArtifact(artifactID, userID uuid.UUID) (*models.GenerationArtifact, error) {
	artifact, err := s.getArtifactWithRelations(artifactID)
	if err != nil {
		return nil, err
	}

	if _, err := s.findProjectForRead(artifact.ProjectID, userID); err != nil {
		if errors.Is(err, ErrArtifactProjectNotFound) {
			return nil, ErrArtifactNotFound
		}
		return nil, err
	}

	return artifact, nil
}

func (s *Service) getArtifactWithRelations(artifactID uuid.UUID) (*models.GenerationArtifact, error) {
	var artifact models.GenerationArtifact
	if err := s.db.
		Preload("GenerationRun").
		Preload("GenerationRun.Template").
		Preload("GenerationRun.TemplateVersion").
		First(&artifact, "id = ?", artifactID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrArtifactNotFound
		}
		return nil, err
	}

	return &artifact, nil
}

func (s *Service) findProjectForRead(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrArtifactProjectNotFound
		}
		return nil, err
	}
	if project.OwnerID != userID && project.Visibility != models.VisibilityPublic {
		return nil, ErrArtifactNotAuthorized
	}
	return &project, nil
}
