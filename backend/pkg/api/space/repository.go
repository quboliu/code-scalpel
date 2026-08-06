package space

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations Service, CollabService and
// blobStoreContext need, decoupling Space business logic from the concrete
// GORM/database driver. Errors are passed through unwrapped from the
// underlying store (callers still match not-found conditions via
// errors.Is(err, gorm.ErrRecordNotFound)).
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories (job/label/project/generation/workspace/studio/
// diagramset/artifact/observability/doccollection/diagramparadigm). Unlike
// diagramparadigm, every Space call site already threaded a real ctx through
// .WithContext(ctx) before this seam — that threading is preserved exactly
// (no call site is downgraded to context.Background()).
type Repository interface {
	// WithinTx runs fn against a Repository bound to a single database
	// transaction: fn's writes commit only if it returns nil, and roll back
	// otherwise. Used by every multi-step write path (CreateItem,
	// PublishGeneratedMarkdown, UploadFile, UpdateContent, DeleteItem,
	// RenameItem, CompleteUpload, StoreSnapshot, WriteBackDocumentMarkdown).
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	// ---------- ProjectSpaceItem ----------

	// FindItemByID loads an item by id with no scope filter. Used by
	// StoreSnapshot's item lookup (collab sidecar already trusts the id).
	FindItemByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceItem, error)

	// FindOwnedItemByID loads an item scoped to (id, owner_id). Used by
	// PromoteFile and WriteBackDocumentMarkdown's ownership guard.
	FindOwnedItemByID(ctx context.Context, id, ownerID uuid.UUID) (*models.ProjectSpaceItem, error)

	// FindVisibleItemByID loads an item scoped to (id, project_id) and
	// visible to userID (visibility=project OR owner_id=userID). Used by
	// ListRevisions.
	FindVisibleItemByID(ctx context.Context, id, projectID, userID uuid.UUID) (*models.ProjectSpaceItem, error)

	// FindItemByProjectPath loads an item by (project_id, path) with no
	// deleted_at / visibility filter — mirrors the pre-seam queries, which
	// never filtered soft-deleted rows on this lookup shape. Used by
	// PublishGeneratedMarkdown, UploadFile, UpdateContent, RenameItem's
	// final reload, ensureParentDirs and findParentID.
	FindItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error)

	// FindVisibleItemByProjectPath adds a (visibility=project OR
	// owner_id=userID) filter on top of FindItemByProjectPath. Used by
	// findItemByPath's read (non-write) branch.
	FindVisibleItemByProjectPath(ctx context.Context, projectID, userID uuid.UUID, path string) (*models.ProjectSpaceItem, error)

	// FindLiveItemByProjectPath adds a deleted_at IS NULL filter (no lock).
	// Used by RenameItem's fromPath==toPath no-op branch.
	FindLiveItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error)

	// LockLiveItemByProjectPath adds deleted_at IS NULL plus a SELECT ...
	// FOR UPDATE row lock. Must be called on a Repository obtained via
	// WithinTx. Used by DeleteItem's root-item lookup, RenameItem's
	// from-item lookup, and findItemForPath (RenameItem's to-path /
	// parent-path lookups).
	LockLiveItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error)

	// FindLiveItemByIDAndProject loads an item scoped to (id, project_id,
	// deleted_at IS NULL). Used by latestProfileArtifact.
	FindLiveItemByIDAndProject(ctx context.Context, id, projectID uuid.UUID) (*models.ProjectSpaceItem, error)

	// FindItemPathLtreeByProjectPath loads only the path_ltree column of the
	// item at (project_id, path). Used by RenameItem's new-parent ltree
	// lookup.
	FindItemPathLtreeByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error)

	// FindItemPathLtreeByID loads only the path_ltree column of the item
	// identified by id, with no scope filter. Used by updateItemLtree to
	// resolve a newly-created item's parent ltree.
	FindItemPathLtreeByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceItem, error)

	// ListVisibleItemsForTree returns every item in projectID visible to
	// userID (visibility=project OR owner_id=userID), ordered by path.
	// Used by ListTree's cache-miss path.
	ListVisibleItemsForTree(ctx context.Context, projectID, userID uuid.UUID) ([]models.ProjectSpaceItem, error)

	// ListSubtreeForUpdate returns every live item at dirPath or under it
	// (path LIKE dirPath/%), ordered by path ascending, locked FOR UPDATE.
	// Must be called on a Repository obtained via WithinTx. Used by
	// findSubtreeItemsByPath (DeleteItem / RenameItem's subtree walks).
	ListSubtreeForUpdate(ctx context.Context, projectID uuid.UUID, dirPath string) ([]models.ProjectSpaceItem, error)

	// CountItemsByPath counts items at (project_id, path) — used by
	// CreateItem's duplicate-path guard.
	CountItemsByPath(ctx context.Context, projectID uuid.UUID, path string) (int64, error)

	// CreateItem inserts a new item row, populating generated fields on the
	// passed struct.
	CreateItem(ctx context.Context, row *models.ProjectSpaceItem) error

	// UpdateItemFields applies a partial update to the item identified by
	// row's primary key (GORM Model(row).Updates semantics).
	UpdateItemFields(ctx context.Context, row *models.ProjectSpaceItem, updates map[string]any) error

	// UpdateItemByID applies a partial update to the item identified by id,
	// with no additional scope filter (caller has already
	// loaded+authorized/locked the row). Used by RenameItem's per-item path
	// and parent_id rewrites, where only the id (not the full row) is held.
	UpdateItemByID(ctx context.Context, id uuid.UUID, updates map[string]any) error

	// DeleteSubtree deletes every live item at dirPath or under it (path =
	// dirPath OR path LIKE dirPath/%), scoped to projectID. Returns rows
	// affected. Used by DeleteItem and RenameItem's overwrite branch.
	DeleteSubtree(ctx context.Context, projectID uuid.UUID, dirPath string) (int64, error)

	// ---------- ProjectSpaceRevision ----------

	// FindRevisionByID loads a revision by id with no scope filter. Used by
	// PromoteFile and GetContent's current-revision lookup.
	FindRevisionByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceRevision, error)

	// FindLiveRevisionByIDAndProject loads a revision scoped to (id,
	// project_id, deleted_at IS NULL). Used by latestProfileArtifact.
	FindLiveRevisionByIDAndProject(ctx context.Context, id, projectID uuid.UUID) (*models.ProjectSpaceRevision, error)

	// ListRevisionsByItemID returns every revision of itemID, newest
	// version_no first. Used by ListRevisions.
	ListRevisionsByItemID(ctx context.Context, itemID uuid.UUID) ([]models.ProjectSpaceRevision, error)

	// MaxRevisionVersionNo returns COALESCE(MAX(version_no), 0) across
	// itemID's revisions. Used by createRevisionData and StoreSnapshot.
	MaxRevisionVersionNo(ctx context.Context, itemID uuid.UUID) (int, error)

	// CreateRevision inserts a new immutable revision row.
	CreateRevision(ctx context.Context, row *models.ProjectSpaceRevision) error

	// SoftDeleteRevisionsByItemIDs soft-deletes every live revision whose
	// item_id is in ids. Used by cascadeSoftDeleteRevisions.
	SoftDeleteRevisionsByItemIDs(ctx context.Context, ids []uuid.UUID) error

	// ---------- ProjectSpaceBlob (CAS) ----------

	// FindBlobByID loads a blob by id with no scope filter.
	FindBlobByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceBlob, error)

	// FindCommittedBlobBySHA256 loads a committed blob matching sha256 —
	// used by the CAS dedup ("秒传") check in findOrCreateBlob and
	// InitUpload.
	FindCommittedBlobBySHA256(ctx context.Context, sha256 string) (*models.ProjectSpaceBlob, error)

	// CreateBlob inserts a new blob row.
	CreateBlob(ctx context.Context, row *models.ProjectSpaceBlob) error

	// UpdateBlobFields applies a partial update to the blob identified by
	// row's primary key.
	UpdateBlobFields(ctx context.Context, row *models.ProjectSpaceBlob, updates map[string]any) error

	// IncrementBlobRefCount bumps ref_count by 1 for the blob identified by
	// id. Used whenever an existing blob gains another referencing
	// revision (dedup hit, presigned-upload dedup, CompleteUpload).
	IncrementBlobRefCount(ctx context.Context, id uuid.UUID) error

	// ---------- ltree ----------

	// RewriteSubtreeLtree retargets an entire subtree's path_ltree column
	// (raw ltree SQL) from oldLtree to newLtree, scoped to projectID. Used
	// by RenameItem when a move crosses a parent boundary.
	RewriteSubtreeLtree(ctx context.Context, projectID uuid.UUID, oldLtree, newLtree string) error

	// ---------- Project (authorization) ----------

	// FindProjectByID loads a project by id with no scope filter — caller
	// (authorizeProject) applies the read/write authorization check itself.
	FindProjectByID(ctx context.Context, id uuid.UUID) (*models.Project, error)

	// ---------- ArtifactRun (profile card) ----------

	// FindLatestProfileArtifactRun loads the most recent profile-track
	// artifact run for projectID. Used by latestProfileArtifact.
	FindLatestProfileArtifactRun(ctx context.Context, projectID uuid.UUID) (*models.ArtifactRun, error)

	// ---------- Cross-project aggregation ----------

	// ListMyFiles returns userID's own Space files across every project
	// (owner-scoped, item_type=file, profile cards excluded), optionally
	// filtered by filter.Kinds / filter.Query, paginated per
	// filter.PageSize/Offset, plus the total matching count.
	ListMyFiles(ctx context.Context, userID uuid.UUID, filter MyFilesFilter) ([]MyFilesRow, int64, error)

	// ---------- ProjectSpaceCollabDoc ----------

	// FindCollabDocByItemID loads the collab snapshot doc for itemID.
	FindCollabDocByItemID(ctx context.Context, itemID uuid.UUID) (*models.ProjectSpaceCollabDoc, error)

	// SaveCollabDoc upserts a collab doc row (GORM Save semantics, keyed on
	// ItemID's primary key).
	SaveCollabDoc(ctx context.Context, row *models.ProjectSpaceCollabDoc) error

	// UpdateCollabDocSnapshotRevision sets snapshot_revision_id for the
	// collab doc identified by item_id.
	UpdateCollabDocSnapshotRevision(ctx context.Context, itemID, revisionID uuid.UUID) error
}

// MyFilesFilter narrows/paginates Repository.ListMyFiles. Empty Kinds/Query
// impose no filter.
type MyFilesFilter struct {
	Kinds    []string
	Query    string
	PageSize int
	Offset   int
}

// MyFilesRow is one row of Repository.ListMyFiles' joined
// (project_space_items ⋈ projects) projection.
type MyFilesRow struct {
	ID          string
	ProjectID   string
	ProjectName string
	Path        string
	Name        string
	FileKind    string
	UpdatedAt   time.Time
}
