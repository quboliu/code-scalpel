package profile

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) CreateProfile(ctx context.Context, record *models.ProfileUpload) error {
	return r.db.WithContext(ctx).Create(record).Error
}

func (r *gormRepository) ListProfilesByProject(ctx context.Context, projectID string) ([]models.ProfileUpload, error) {
	var records []models.ProfileUpload
	if err := r.db.WithContext(ctx).Where("project_id = ?", projectID).
		Order("created_at DESC").
		Find(&records).Error; err != nil {
		return nil, err
	}
	return records, nil
}

func (r *gormRepository) FindProfile(ctx context.Context, profileID, projectID string) (*models.ProfileUpload, error) {
	var record models.ProfileUpload
	if err := r.db.WithContext(ctx).Where("id = ? AND project_id = ?", profileID, projectID).
		First(&record).Error; err != nil {
		return nil, err
	}
	return &record, nil
}
