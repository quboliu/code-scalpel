package project

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var (
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to access this project")
)

// Service handles project business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new project service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// Create creates a new project.
func (s *Service) Create(ownerID uuid.UUID, req CreateProjectRequest) (*models.Project, error) {
	project := models.Project{
		OwnerID:     ownerID,
		Name:        req.Name,
		Description: req.Description,
		Visibility:  models.Visibility(req.Visibility),
		SourceType:  models.SourceType(req.SourceType),
		SourceURL:   req.SourceURL,
		Language:    req.Language,
	}

	if err := s.db.Create(&project).Error; err != nil {
		return nil, err
	}

	return &project, nil
}

// GetByID retrieves a project by ID.
func (s *Service) GetByID(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check access: user must be owner or project must be public.
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}

	return &project, nil
}

// List retrieves projects for a user. Backward-compatible wrapper over
// ListWithQuery with no text search.
func (s *Service) List(userID uuid.UUID, page, pageSize int, includePublic bool) ([]models.Project, int64, error) {
	return s.ListWithQuery(userID, page, pageSize, includePublic, "")
}

// ListWithQuery retrieves projects for a user with an optional name search.
// q 非空时按名称模糊匹配（大小写不敏感），用于 @codeset 候选浮层（ADR 0015 §A.3）。
// owner-scope 语义不变：includePublic=false 只返回 owner 自有（Fork-first 默认）。
func (s *Service) ListWithQuery(userID uuid.UUID, page, pageSize int, includePublic bool, q string) ([]models.Project, int64, error) {
	var projects []models.Project
	var total int64

	query := s.db.Model(&models.Project{})

	// Owner-scoped visibility (Fork-first): own assets, plus public ones when asked.
	if includePublic {
		clause, args := assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Clause()
		query = query.Where(clause, args...)
	} else {
		clause, args := assets.Scope("").Own(userID).Clause()
		query = query.Where(clause, args...)
	}

	if q = strings.TrimSpace(q); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

	// Get total count
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	// Get paginated results
	offset := (page - 1) * pageSize
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&projects).Error; err != nil {
		return nil, 0, err
	}

	return projects, total, nil
}

// Update updates a project.
func (s *Service) Update(projectID, userID uuid.UUID, req UpdateProjectRequest) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check ownership.
	if !assets.CanMutate(userID, project.OwnerID) {
		return nil, ErrNotAuthorized
	}

	// Apply updates
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Visibility != nil {
		updates["visibility"] = *req.Visibility
	}

	if len(updates) > 0 {
		if err := s.db.Model(&project).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	// Reload project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}

	return &project, nil
}

// Delete soft-deletes a project.
func (s *Service) Delete(projectID, userID uuid.UUID) error {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrProjectNotFound
		}
		return err
	}

	// Check ownership.
	if !assets.CanMutate(userID, project.OwnerID) {
		return ErrNotAuthorized
	}

	return s.db.Delete(&project).Error
}
