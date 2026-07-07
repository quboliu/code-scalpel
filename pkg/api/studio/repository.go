package studio

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations NodeService needs,
// decoupling the Studio workspace tree (studio_nodes) business logic from the
// concrete GORM/database driver. Errors are passed through unwrapped from the
// underlying store (e.g. callers still match not-found conditions via
// errors.Is(err, gorm.ErrRecordNotFound)).
type Repository interface {
	// CreateNode persists a new studio_nodes row, populating node.ID and the
	// timestamp fields on success.
	CreateNode(ctx context.Context, node *models.StudioNode) error

	// ListNodesByOwner returns every node owned by ownerID, ordered by
	// sort_order ASC, created_at ASC.
	ListNodesByOwner(ctx context.Context, ownerID uuid.UUID) ([]models.StudioNode, error)

	// UpdateNodeFields applies a partial column update to the node identified
	// by (nodeID, ownerID).
	UpdateNodeFields(ctx context.Context, nodeID, ownerID uuid.UUID, updates map[string]any) error

	// CountChildren returns how many nodes have parentID as their parent,
	// scoped to ownerID.
	CountChildren(ctx context.Context, ownerID, parentID uuid.UUID) (int64, error)

	// DeleteNodeForOwner deletes the node identified by (nodeID, ownerID) and
	// reports how many rows were affected (0 means "not found").
	DeleteNodeForOwner(ctx context.Context, nodeID, ownerID uuid.UUID) (int64, error)

	// FindNodeParentByID loads only the parent_id column of the node
	// identified by (nodeID, ownerID); used to walk the ancestor chain during
	// cycle detection.
	FindNodeParentByID(ctx context.Context, nodeID, ownerID uuid.UUID) (*uuid.UUID, error)

	// FindNodeByIDForOwner loads the node identified by (nodeID, ownerID).
	FindNodeByIDForOwner(ctx context.Context, nodeID, ownerID uuid.UUID) (*models.StudioNode, error)
}
