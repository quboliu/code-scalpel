package codeannotation

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operations Service needs for code
// annotations and their owning projects. Service depends on this interface
// rather than a concrete *gorm.DB so data-access details stay out of the
// business logic and can be swapped (e.g. for tests).
type Repository interface {
	// FindProjectByID loads a project by id. Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing project.
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// ListByProject returns annotations for projectID ordered by file path,
	// start line, then creation time. When filePath is non-empty, results
	// are restricted to that exact (already-normalized) path.
	ListByProject(ctx context.Context, projectID uuid.UUID, filePath string) ([]models.CodeAnnotation, error)

	// Create persists a new annotation, populating generated fields (id,
	// timestamps) on the passed struct.
	Create(ctx context.Context, annotation *models.CodeAnnotation) error

	// FindByIDForProject loads an annotation scoped to a project. Callers
	// should use errors.Is(err, gorm.ErrRecordNotFound) to detect a missing
	// annotation.
	FindByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (*models.CodeAnnotation, error)

	// Save persists all fields of an existing annotation.
	Save(ctx context.Context, annotation *models.CodeAnnotation) error

	// DeleteByIDForProject deletes an annotation scoped to a project and
	// reports how many rows were affected (0 means "not found").
	DeleteByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (int64, error)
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

func (r *gormRepository) ListByProject(ctx context.Context, projectID uuid.UUID, filePath string) ([]models.CodeAnnotation, error) {
	query := r.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("file_path ASC, start_line ASC, created_at ASC")
	if filePath != "" {
		query = query.Where("file_path = ?", filePath)
	}

	var items []models.CodeAnnotation
	if err := query.Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *gormRepository) Create(ctx context.Context, annotation *models.CodeAnnotation) error {
	return r.db.WithContext(ctx).Create(annotation).Error
}

func (r *gormRepository) FindByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (*models.CodeAnnotation, error) {
	var annotation models.CodeAnnotation
	if err := r.db.WithContext(ctx).
		Where("id = ? AND project_id = ?", annotationID, projectID).
		First(&annotation).Error; err != nil {
		return nil, err
	}
	return &annotation, nil
}

func (r *gormRepository) Save(ctx context.Context, annotation *models.CodeAnnotation) error {
	return r.db.WithContext(ctx).Save(annotation).Error
}

func (r *gormRepository) DeleteByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("id = ? AND project_id = ?", annotationID, projectID).
		Delete(&models.CodeAnnotation{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}
