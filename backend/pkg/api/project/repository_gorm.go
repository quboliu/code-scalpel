package project

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) Create(ctx context.Context, project *models.Project) error {
	return r.db.WithContext(ctx).Create(project).Error
}

func (r *gormRepository) FindByID(ctx context.Context, id uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

func (r *gormRepository) FindForOwner(ctx context.Context, filter ProjectQueryFilter) ([]models.Project, error) {
	var projects []models.Project

	query := r.db.WithContext(ctx).Model(&models.Project{})

	// Owner-scoped visibility (Fork-first): own assets, plus public ones when asked.
	if filter.IncludePublic {
		clause, args := assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(filter.OwnerID).Clause()
		query = query.Where(clause, args...)
	} else {
		clause, args := assets.Scope("").Own(filter.OwnerID).Clause()
		query = query.Where(clause, args...)
	}

	if q := strings.TrimSpace(filter.Q); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}
	if len(filter.Visibilities) > 0 {
		query = query.Where("visibility IN ?", filter.Visibilities)
	}
	if len(filter.SourceTypes) > 0 {
		query = query.Where("source_type IN ?", filter.SourceTypes)
	}

	if err := query.Find(&projects).Error; err != nil {
		return nil, err
	}
	return projects, nil
}

func (r *gormRepository) UpdateFields(ctx context.Context, id uuid.UUID, updates map[string]interface{}) error {
	return r.db.WithContext(ctx).Model(&models.Project{}).Where("id = ?", id).Updates(updates).Error
}

func (r *gormRepository) Delete(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&models.Project{}, "id = ?", id).Error
}

func (r *gormRepository) FindJobsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID, jobType models.JobType) ([]models.Job, error) {
	var jobs []models.Job
	err := r.db.WithContext(ctx).
		Where("project_id IN ? AND job_type = ?", projectIDs, jobType).
		Order("project_id ASC, created_at DESC, updated_at DESC").
		Find(&jobs).Error
	if err != nil {
		return nil, err
	}
	return jobs, nil
}

func (r *gormRepository) FindFingerprintsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID) ([]models.ProjectFileFingerprint, error) {
	var rows []models.ProjectFileFingerprint
	err := r.db.WithContext(ctx).
		Select("project_id", "file_path", "language").
		Where("project_id IN ?", projectIDs).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) FindInsightSnapshotsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID) ([]models.GraphInsightSnapshot, error) {
	var snapshots []models.GraphInsightSnapshot
	err := r.db.WithContext(ctx).
		Where("project_id IN ?", projectIDs).
		Order("project_id ASC, built_at DESC, updated_at DESC").
		Find(&snapshots).Error
	if err != nil {
		return nil, err
	}
	return snapshots, nil
}
