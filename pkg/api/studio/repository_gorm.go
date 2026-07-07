package studio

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

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// CreateNode persists a new studio_nodes row.
func (r *gormRepository) CreateNode(ctx context.Context, node *models.StudioNode) error {
	return r.db.WithContext(ctx).Create(node).Error
}

// ListNodesByOwner returns every node owned by ownerID, ordered by
// sort_order ASC, created_at ASC.
func (r *gormRepository) ListNodesByOwner(ctx context.Context, ownerID uuid.UUID) ([]models.StudioNode, error) {
	var nodes []models.StudioNode
	if err := r.db.WithContext(ctx).
		Where("owner_id = ?", ownerID).
		Order("sort_order ASC, created_at ASC").
		Find(&nodes).Error; err != nil {
		return nil, err
	}
	return nodes, nil
}

// UpdateNodeFields applies a partial column update to the node identified by
// (nodeID, ownerID).
func (r *gormRepository) UpdateNodeFields(ctx context.Context, nodeID, ownerID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.StudioNode{}).
		Where("id = ? AND owner_id = ?", nodeID, ownerID).
		Updates(updates).Error
}

// CountChildren returns how many nodes have parentID as their parent, scoped
// to ownerID.
func (r *gormRepository) CountChildren(ctx context.Context, ownerID, parentID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.StudioNode{}).
		Where("owner_id = ? AND parent_id = ?", ownerID, parentID).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

// DeleteNodeForOwner deletes the node identified by (nodeID, ownerID) and
// reports how many rows were affected.
func (r *gormRepository) DeleteNodeForOwner(ctx context.Context, nodeID, ownerID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ? AND owner_id = ?", nodeID, ownerID).Delete(&models.StudioNode{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}

// FindNodeParentByID loads only the parent_id column of the node identified
// by (nodeID, ownerID).
func (r *gormRepository) FindNodeParentByID(ctx context.Context, nodeID, ownerID uuid.UUID) (*uuid.UUID, error) {
	var node models.StudioNode
	if err := r.db.WithContext(ctx).Select("parent_id").
		Where("id = ? AND owner_id = ?", nodeID, ownerID).
		First(&node).Error; err != nil {
		return nil, err
	}
	return node.ParentID, nil
}

// FindNodeByIDForOwner loads the node identified by (nodeID, ownerID).
func (r *gormRepository) FindNodeByIDForOwner(ctx context.Context, nodeID, ownerID uuid.UUID) (*models.StudioNode, error) {
	var node models.StudioNode
	if err := r.db.WithContext(ctx).Where("id = ? AND owner_id = ?", nodeID, ownerID).First(&node).Error; err != nil {
		return nil, err
	}
	return &node, nil
}
