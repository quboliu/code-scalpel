package label

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// AssetLabelRow pairs an asset id with a label id attached to it. Used by
// Repository.LabelsForDiagramAssets / LabelsForDocumentAssets so the service
// can group rows into an asset-id -> label-ids map without the repository
// leaking its join-query shape.
type AssetLabelRow struct {
	AssetID uuid.UUID
	LabelID uuid.UUID
}

// Repository abstracts the persistence operations Service needs for labels
// and their cross-type asset memberships, isolating GORM (table names, joins,
// raw SQL) behind an interface so Service can be reasoned about and tested
// without a live database.
type Repository interface {
	// ListByOwner returns ownerID's labels ordered by name.
	ListByOwner(ctx context.Context, ownerID uuid.UUID) ([]models.StudioLabel, error)

	// MemberCounts returns, for every label across both join tables
	// (label_diagram_sets + label_documents), the total number of attached
	// assets keyed by label id. Labels with no members are absent from the
	// map (zero value on lookup).
	MemberCounts(ctx context.Context) (map[uuid.UUID]int64, error)

	// FindOwned loads the label with labelID scoped to ownerID. Callers
	// should use errors.Is(err, gorm.ErrRecordNotFound) to detect a missing
	// (or not-owned) label.
	FindOwned(ctx context.Context, labelID, ownerID uuid.UUID) (*models.StudioLabel, error)

	// CountByOwnerAndName counts ownerID's labels named name, excluding
	// excludeID (pass uuid.Nil to not exclude anything). Used for the
	// (owner, name) uniqueness check ahead of create/rename.
	CountByOwnerAndName(ctx context.Context, ownerID uuid.UUID, name string, excludeID uuid.UUID) (int64, error)

	// Create persists a new label, populating generated fields (id,
	// timestamps) on the passed struct.
	Create(ctx context.Context, label *models.StudioLabel) error

	// UpdateFields applies a partial column update to the label identified
	// by (labelID, ownerID).
	UpdateFields(ctx context.Context, labelID, ownerID uuid.UUID, updates map[string]any) error

	// DeleteOwned deletes the label identified by (labelID, ownerID) and
	// reports how many rows were affected (0 means "not found").
	DeleteOwned(ctx context.Context, labelID, ownerID uuid.UUID) (int64, error)

	// AttachDiagram links a diagram-set to a label (idempotent: no-op if the
	// pair already exists).
	AttachDiagram(ctx context.Context, labelID, diagramSetID uuid.UUID) error

	// AttachDocument links a document to a label (idempotent: no-op if the
	// pair already exists).
	AttachDocument(ctx context.Context, labelID, documentID uuid.UUID) error

	// DetachDiagram removes a diagram-set/label membership (idempotent;
	// no-op if absent).
	DetachDiagram(ctx context.Context, labelID, diagramSetID uuid.UUID) error

	// DetachDocument removes a document/label membership (idempotent;
	// no-op if absent).
	DetachDocument(ctx context.Context, labelID, documentID uuid.UUID) error

	// DiagramIDsForLabel returns the diagram-set ids carrying labelID.
	DiagramIDsForLabel(ctx context.Context, labelID uuid.UUID) ([]uuid.UUID, error)

	// DocumentIDsForLabel returns the document ids carrying labelID.
	DocumentIDsForLabel(ctx context.Context, labelID uuid.UUID) ([]uuid.UUID, error)

	// LabelsForDiagramAssets returns (asset id, label id) rows for the given
	// diagram-set ids, restricted to labels owned by ownerID.
	LabelsForDiagramAssets(ctx context.Context, ownerID uuid.UUID, assetIDs []uuid.UUID) ([]AssetLabelRow, error)

	// LabelsForDocumentAssets returns (asset id, label id) rows for the given
	// document ids, restricted to labels owned by ownerID.
	LabelsForDocumentAssets(ctx context.Context, ownerID uuid.UUID, assetIDs []uuid.UUID) ([]AssetLabelRow, error)

	// CountOwnedDiagram counts diagram_sets rows matching (id, owner_id) —
	// i.e. whether assetID exists and is owned by ownerID.
	CountOwnedDiagram(ctx context.Context, ownerID, assetID uuid.UUID) (int64, error)

	// CountOwnedDocument counts documents rows matching (id, created_by)
	// whose parent collection is owned by ownerID.
	CountOwnedDocument(ctx context.Context, ownerID, assetID uuid.UUID) (int64, error)
}
