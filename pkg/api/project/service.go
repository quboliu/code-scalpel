package project

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var (
	ErrProjectNotFound           = errors.New("project not found")
	ErrNotAuthorized             = errors.New("not authorized to access this project")
	ErrSourceURLRequired         = errors.New("source_url is required for git_url projects")
	ErrSourceImportUnavailable   = errors.New("source import is unavailable")
	ErrSourceArchiveImportFailed = errors.New("source archive import failed")
)

// Service handles project business logic.
type Service struct {
	db             *gorm.DB
	sourceImporter SourceImporter
}

// NewService creates a new project service.
func NewService(db *gorm.DB, importers ...SourceImporter) *Service {
	var importer SourceImporter
	if len(importers) > 0 {
		importer = importers[0]
	}
	return &Service{db: db, sourceImporter: importer}
}

// SourceImportError wraps failures that happen after the project row has been
// accepted and while fetching or storing the remote source archive.
type SourceImportError struct {
	Err error
}

func (e *SourceImportError) Error() string {
	return ErrSourceArchiveImportFailed.Error() + ": " + e.Err.Error()
}

func (e *SourceImportError) Unwrap() error {
	return e.Err
}

// Create creates a new project.
func (s *Service) Create(ownerID uuid.UUID, req CreateProjectRequest) (*models.Project, error) {
	return s.CreateWithContext(context.Background(), ownerID, req)
}

// CreateWithContext creates a new project and, for GitHub sources, imports the
// repository archive into the canonical S3 source object before returning.
func (s *Service) CreateWithContext(ctx context.Context, ownerID uuid.UUID, req CreateProjectRequest) (*models.Project, error) {
	sourceType := models.SourceType(req.SourceType)
	sourceURL := strings.TrimSpace(req.SourceURL)
	if sourceType == models.SourceTypeGitURL && sourceURL == "" {
		return nil, ErrSourceURLRequired
	}
	if sourceType != models.SourceTypeGitURL {
		sourceURL = ""
	}

	project := models.Project{
		OwnerID:     ownerID,
		Name:        req.Name,
		Description: req.Description,
		Visibility:  models.Visibility(req.Visibility),
		SourceType:  sourceType,
		SourceURL:   sourceURL,
		Language:    req.Language,
	}

	if err := s.db.Create(&project).Error; err != nil {
		return nil, err
	}

	if project.SourceType == models.SourceTypeGitURL {
		if s.sourceImporter == nil {
			_ = s.db.Delete(&project).Error
			return nil, ErrSourceImportUnavailable
		}
		if err := s.sourceImporter.ImportSource(ctx, project.ID, project.SourceURL); err != nil {
			_ = s.db.Delete(&project).Error
			return nil, &SourceImportError{Err: err}
		}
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
