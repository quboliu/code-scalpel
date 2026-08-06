package workspace

import (
	"context"

	"github.com/google/uuid"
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

func (r *gormRepository) ListBindings(ctx context.Context, projectID, userID uuid.UUID) ([]models.CodesetDiagramSet, error) {
	var bindings []models.CodesetDiagramSet
	err := r.db.WithContext(ctx).
		Preload("DiagramSet").
		Preload("Version").
		Where("project_id = ? AND user_id = ?", projectID, userID).
		Order("created_at DESC").
		Find(&bindings).Error
	return bindings, err
}

func (r *gormRepository) FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

func (r *gormRepository) FindDiagramSetByID(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSet, error) {
	var ds models.DiagramSet
	if err := r.db.WithContext(ctx).First(&ds, "id = ?", diagramSetID).Error; err != nil {
		return nil, err
	}
	return &ds, nil
}

func (r *gormRepository) FindBinding(ctx context.Context, projectID, diagramSetID, userID uuid.UUID) (*models.CodesetDiagramSet, error) {
	var existing models.CodesetDiagramSet
	err := r.db.WithContext(ctx).Where("project_id = ? AND diagram_set_id = ? AND user_id = ?",
		projectID, diagramSetID, userID).First(&existing).Error
	if err != nil {
		return nil, err
	}
	return &existing, nil
}

func (r *gormRepository) FindDefaultVersion(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSetVersion, error) {
	var defaultVersion models.DiagramSetVersion
	err := r.db.WithContext(ctx).Where("diagram_set_id = ? AND is_default = ?", diagramSetID, true).
		First(&defaultVersion).Error
	if err != nil {
		return nil, err
	}
	return &defaultVersion, nil
}

func (r *gormRepository) CreateBinding(ctx context.Context, binding *models.CodesetDiagramSet) error {
	return r.db.WithContext(ctx).Create(binding).Error
}

func (r *gormRepository) LoadBindingWithRelations(ctx context.Context, binding *models.CodesetDiagramSet) {
	r.db.WithContext(ctx).Preload("DiagramSet").Preload("Version").First(binding, "id = ?", binding.ID)
}

func (r *gormRepository) DeleteBinding(ctx context.Context, bindingID, userID uuid.UUID) (int64, error) {
	result := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", bindingID, userID).
		Delete(&models.CodesetDiagramSet{})
	if result.Error != nil {
		return 0, result.Error
	}
	return result.RowsAffected, nil
}
