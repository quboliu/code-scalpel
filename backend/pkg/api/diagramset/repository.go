package diagramset

import (
	"context"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// Repository abstracts the persistence operations Service needs, decoupling
// diagram-set business logic from the concrete GORM/database driver. Errors
// are passed through unwrapped from the underlying store (callers still
// match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound)).
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories (job/label/project/generation/workspace/studio). Call
// sites in Service methods that never received a ctx parameter pass
// context.Background() — this reproduces the exact pre-seam behavior, since
// GORM already defaulted to context.Background() whenever .WithContext was
// never called.
type Repository interface {
	// WithinTx runs fn against a Repository bound to a single database
	// transaction: fn's writes commit only if it returns nil, and roll back
	// otherwise. Used by CreateVersion / Publish / Unpublish, whose
	// multi-step writes (row lock, version insert, main-table sync) must be
	// atomic.
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	// FindByID loads a diagram set by id with no scope/preload applied.
	// Used by mutation guards (getMutableDiagramSet) that re-check
	// ownership/builtin status themselves.
	FindByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error)

	// IsPlatformOwner reports whether ownerID is the system platform account.
	// It prevents a user-owned row from gaining builtin snapshot bypass merely
	// by carrying source_kind='builtin'.
	IsPlatformOwner(ctx context.Context, ownerID uuid.UUID) (bool, error)

	// FindVisibleByID loads a diagram set by id with Tags preloaded,
	// filtered to rows visible to userID (owner OR public).
	FindVisibleByID(ctx context.Context, userID, id uuid.UUID) (*models.DiagramSet, error)

	// FindPublicByID loads a diagram set by id with Tags preloaded,
	// filtered to visibility=public rows only. Used by Fork's source lookup.
	FindPublicByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error)

	// FindThumbnailRef loads only the thumbnail/thumbnail_status columns of
	// a diagram set by id. When userID is uuid.Nil, the result is further
	// restricted to public rows with no published-version pointer
	// (unauthenticated thumbnail proxy); otherwise to rows visible to
	// userID.
	FindThumbnailRef(ctx context.Context, userID, id uuid.UUID) (*models.DiagramSet, error)

	// ListDiagramSets returns a filtered, paginated page of diagram sets
	// (Tags preloaded) plus the total matching count. filter.Scope selects
	// the visibility window ("public" / "mine" / default-visible), mirroring
	// ListFilter's documented semantics.
	ListDiagramSets(ctx context.Context, userID uuid.UUID, filter ListFilter) ([]models.DiagramSet, int64, error)

	// ListOwnedDiagramSetsForStudio returns the caller's own non-builtin
	// diagrams (Studio aggregate view), optionally restricted by filter.IDs
	// and filter.Query/Status.
	ListOwnedDiagramSetsForStudio(ctx context.Context, userID uuid.UUID, filter StudioListFilter) ([]models.DiagramSet, error)

	// ListDiagramSetsByIDs returns diagram sets (Tags preloaded) matching
	// ids, filtered to rows visible to userID. Used by Search's vector path.
	ListDiagramSetsByIDs(ctx context.Context, userID uuid.UUID, ids []uuid.UUID) ([]models.DiagramSet, error)

	// CreateDiagramSet inserts a new diagram set row, populating generated
	// fields (id, timestamps) on the passed struct.
	CreateDiagramSet(ctx context.Context, row *models.DiagramSet) error

	// UpdateDiagramSetFields applies a partial update to the diagram set
	// identified by row's primary key, with no additional scope filter
	// (the caller has already loaded+authorized row via FindByID).
	UpdateDiagramSetFields(ctx context.Context, row *models.DiagramSet, updates map[string]any) error

	// UpdateOwnedDiagramSetFields applies a partial update to the diagram
	// set identified by id, scoped to rows owned by userID
	// (assets.Scope("").Own(userID)). Returns rows affected (0 = not
	// found/not owned). Used inside WithinTx by CreateVersion / Publish /
	// Unpublish's main-table sync step.
	UpdateOwnedDiagramSetFields(ctx context.Context, userID, id uuid.UUID, updates map[string]any) (int64, error)

	// DeleteDiagramSet deletes the diagram set identified by id, scoped to
	// rows owned by userID. Returns rows affected (0 = not found/not owned).
	DeleteDiagramSet(ctx context.Context, userID, id uuid.UUID) (int64, error)

	// LockDiagramSetForUpdate loads a diagram set row with SELECT ... FOR
	// UPDATE. Must be called on a Repository obtained via WithinTx.
	LockDiagramSetForUpdate(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error)

	// FindActiveForkID delegates to assets.ExistingActiveForkID, reporting
	// an existing non-archived fork of srcID owned by userID, if any.
	FindActiveForkID(ctx context.Context, opts assets.ForkGuardOptions, userID, srcID uuid.UUID) (*uuid.UUID, error)

	// ListVersionsByIDs loads diagram set versions by id, unordered/unfiltered
	// beyond the id list. Used by applyPublishedSnapshotsForViewer to batch
	// load published-version snapshots.
	ListVersionsByIDs(ctx context.Context, ids []uuid.UUID) ([]models.DiagramSetVersion, error)

	// ListDiagramSetVersions returns every version of diagramSetID, newest
	// version_no first. When onlyVersionID is non-nil, the result is
	// additionally restricted to that single version id (non-owner /
	// non-builtin read path, which may only see the published version).
	ListDiagramSetVersions(ctx context.Context, diagramSetID uuid.UUID, onlyVersionID *uuid.UUID) ([]models.DiagramSetVersion, error)

	// FindVersionByIDAndDiagramSet loads one version scoped to its parent
	// diagram set id.
	FindVersionByIDAndDiagramSet(ctx context.Context, versionID, diagramSetID uuid.UUID) (*models.DiagramSetVersion, error)

	// FindVersionByDiagramSetAndNo loads the version row matching
	// (diagramSetID, versionNo). Used by ensureCurrentDiagramSourceVersion
	// to check whether the main-table source already matches the latest
	// version row.
	FindVersionByDiagramSetAndNo(ctx context.Context, diagramSetID uuid.UUID, versionNo int) (*models.DiagramSetVersion, error)

	// MaxVersionNo returns COALESCE(MAX(version_no), 0) across diagramSetID's
	// versions. Must be called on a Repository obtained via WithinTx when
	// used alongside a row lock (CreateVersion / Publish's snapshot step).
	MaxVersionNo(ctx context.Context, diagramSetID uuid.UUID) (int, error)

	// ClearDefaultVersion unsets is_default on every version of
	// diagramSetID. Called before inserting a new default version.
	ClearDefaultVersion(ctx context.Context, diagramSetID uuid.UUID) error

	// CreateDiagramSetVersion inserts a new immutable version row.
	CreateDiagramSetVersion(ctx context.Context, version *models.DiagramSetVersion) error

	// DeleteUserTags removes every namespace=user tag row for diagramID.
	// Auto-namespace tags are left untouched.
	DeleteUserTags(ctx context.Context, diagramID uuid.UUID) error

	// CreateDiagramTag inserts a single tag row.
	CreateDiagramTag(ctx context.Context, tag *models.DiagramTag) error

	// FindStyleEmbeddingByDiagramID loads the style-kind embedding for
	// refID/model, scoped to diagram sets visible to userID (joined via
	// diagram_sets).
	FindStyleEmbeddingByDiagramID(ctx context.Context, userID, refID uuid.UUID, model string) (*models.DiagramEmbedding, error)

	// VectorSearch runs the pgvector cosine-distance search over
	// diagram_embeddings for (kind, model), optionally filtered by engine,
	// scoped to diagram sets visible to userID, ascending by distance,
	// limited to limit rows.
	VectorSearch(ctx context.Context, userID uuid.UUID, kind models.DiagramEmbeddingKind, model string, qv pgvector.Vector, engine string, limit int) ([]vectorHit, error)
}
