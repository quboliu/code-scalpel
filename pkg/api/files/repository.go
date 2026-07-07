package files

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operation Service needs to authorize
// file-tree/content access against a project. Service depends on this
// interface rather than a concrete *gorm.DB so data-access details stay out
// of the files business logic and can be swapped (e.g. for tests).
type Repository interface {
	// FindProjectByID loads a project by id. Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing project.
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)
}

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}
