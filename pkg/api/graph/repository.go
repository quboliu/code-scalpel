package graph

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the GORM/Postgres persistence operations the graph
// Service needs, decoupling graph query/business logic from the concrete
// database driver. Errors are passed through unwrapped from the underlying
// store (callers still match not-found conditions via
// errors.Is(err, gorm.ErrRecordNotFound)).
//
// Scope: this seam covers ONLY the package's own Postgres/GORM calls
// (projects, jobs, graph_insight_snapshots, graph_bookmarks,
// graph_map_entity_insights, lexicon_terms, artifact_runs,
// project_space_items/_revisions/_blobs). It does NOT touch the existing
// Neo4j ReadModel seam (the 18 typed readers wired via WithReadModel) and
// does NOT touch pkg/graph/maptile's own *gorm.DB-backed Store, which
// remains externally constructed and injected via WithMapTileStore.
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories (job/label/project/generation/workspace/studio/
// diagramset/artifact/observability/doccollection/diagramparadigm/space/
// doccreation).
type Repository interface {
	// WithinTx runs fn against a Repository bound to a single database
	// transaction: fn's writes commit only if it returns nil, and roll back
	// otherwise. Used by RebuildProjectLayout's inflight-count + job-create
	// (the package's one transaction).
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	// ---------- Project ----------

	// GetProjectByID returns the project identified by projectID. Used by
	// loadAccessibleProject and loadOwnedProject (identical query, reused
	// by both).
	GetProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// ---------- Job ----------

	// CountInflightJobs counts jobs for (projectID, jobType) whose status is
	// in statuses. Called on a Repository obtained via WithinTx
	// (RebuildProjectLayout's in-flight dedup check).
	CountInflightJobs(ctx context.Context, projectID uuid.UUID, jobType models.JobType, statuses []models.JobStatus) (int64, error)

	// CreateJob persists a new job row. Called on a Repository obtained via
	// WithinTx (RebuildProjectLayout's enqueue).
	CreateJob(ctx context.Context, job *models.Job) error

	// NotifyJobReady wakes up workers waiting for jobs in the given language
	// via LISTEN/NOTIFY. Best-effort: failures are logged by the
	// implementation, not returned.
	NotifyJobReady(ctx context.Context, language string)

	// FindLatestSuccessfulJob returns the most recently completed successful
	// job for projectID (any job_type), ordered by completed_at DESC NULLS
	// LAST. Returns nil, gorm.ErrRecordNotFound-wrapped error semantics
	// (First) when none exists. Used by buildProjectVersion.
	FindLatestSuccessfulJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error)

	// FindLatestSuccessfulCodeAnalysisJob returns the most recently
	// completed successful code_analysis job for projectID, ordered by
	// completed_at DESC NULLS LAST. Used by latestCodeAnalysisVersion.
	FindLatestSuccessfulCodeAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error)

	// FindLatestSuccessfulCodeAnalysisJobTiebreak is
	// FindLatestSuccessfulCodeAnalysisJob with an extra created_at DESC
	// tiebreaker. Used by latestMapProjectAnalysisMeta (map_geojson.go).
	// Kept as a distinct method (rather than reusing
	// FindLatestSuccessfulCodeAnalysisJob) to preserve the pre-seam ORDER BY
	// exactly.
	FindLatestSuccessfulCodeAnalysisJobTiebreak(ctx context.Context, projectID uuid.UUID) (*models.Job, error)

	// ListRecentSuccessfulProjectIDs returns up to limit distinct project
	// IDs with at least one successful job, ordered by MAX(completed_at)
	// DESC. Used by prewarmRecentProjects.
	ListRecentSuccessfulProjectIDs(ctx context.Context, limit int) ([]uuid.UUID, error)

	// ---------- GraphInsightSnapshot ----------

	// FindInsightSnapshot returns the persisted insights snapshot for
	// (projectID, version), or gorm.ErrRecordNotFound if none exists.
	FindInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string) (*models.GraphInsightSnapshot, error)

	// UpsertInsightSnapshot inserts or updates the insights snapshot row
	// matching (project_id, version), assigning snapshot's fields.
	UpsertInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string, snapshot *models.GraphInsightSnapshot) error

	// ---------- GraphMapEntityInsight ----------

	// FindMapEntityInsight returns the cached map entity insight for
	// (projectID, kind, key, contextHash), or gorm.ErrRecordNotFound if none
	// exists.
	FindMapEntityInsight(ctx context.Context, projectID uuid.UUID, kind, key, contextHash string) (*models.GraphMapEntityInsight, error)

	// UpsertMapEntityInsight inserts or updates the map entity insight row
	// matching (project_id, entity_kind, entity_key, context_hash),
	// assigning assign's mutable fields onto rec (mirrors the pre-seam
	// Where(...).Assign(assign).FirstOrCreate(&rec) call exactly).
	UpsertMapEntityInsight(ctx context.Context, projectID uuid.UUID, kind, key, contextHash string, assign models.GraphMapEntityInsight, rec *models.GraphMapEntityInsight) error

	// ---------- GraphBookmark ----------

	// ListBookmarksByProject returns all bookmarks for (userID, projectID),
	// ordered by updated_at DESC.
	ListBookmarksByProject(ctx context.Context, userID, projectID uuid.UUID) ([]models.GraphBookmark, error)

	// FindBookmarkByNodeQName returns the bookmark for
	// (userID, projectID, nodeQName), or gorm.ErrRecordNotFound if none
	// exists.
	FindBookmarkByNodeQName(ctx context.Context, userID, projectID uuid.UUID, nodeQName string) (*models.GraphBookmark, error)

	// FindBookmarkByID returns the bookmark scoped to
	// (id, userID, projectID), or gorm.ErrRecordNotFound if none exists.
	FindBookmarkByID(ctx context.Context, id, userID, projectID uuid.UUID) (*models.GraphBookmark, error)

	// InsertBookmark inserts a new bookmark row.
	InsertBookmark(ctx context.Context, bm *models.GraphBookmark) error

	// SaveBookmark updates an existing bookmark row (full-record save).
	SaveBookmark(ctx context.Context, bm *models.GraphBookmark) error

	// DeleteBookmarkByID deletes the bookmark scoped to
	// (id, userID, projectID) and returns the number of rows affected.
	DeleteBookmarkByID(ctx context.Context, id, userID, projectID uuid.UUID) (int64, error)

	// ---------- LexiconTerm ----------

	// FindLexiconTermsByVersion returns up to limit LexiconTerm rows for
	// (projectID, analysisVersion), ordered by
	// entry_kind/scope/scope_ref/term ascending.
	FindLexiconTermsByVersion(ctx context.Context, projectID uuid.UUID, analysisVersion string, limit int) ([]models.LexiconTerm, error)

	// FindLatestLexiconTerms returns up to limit LexiconTerm rows for
	// projectID (any version), ordered by updated_at DESC then
	// entry_kind/scope/scope_ref/term ascending.
	FindLatestLexiconTerms(ctx context.Context, projectID uuid.UUID, limit int) ([]models.LexiconTerm, error)

	// ---------- ArtifactRun ----------

	// FindLatestSucceededArtifactRunByTrack returns the most recently
	// updated succeeded ArtifactRun for (projectID, track), ordered by
	// updated_at DESC.
	FindLatestSucceededArtifactRunByTrack(ctx context.Context, projectID uuid.UUID, track models.ArtifactTrack) (*models.ArtifactRun, error)

	// FindLatestSucceededArtifactRunWithSpaceItem is
	// FindLatestSucceededArtifactRunByTrack scoped to rows with a non-null
	// space_item_id, ordered by finished_at DESC NULLS LAST, updated_at
	// DESC, created_at DESC.
	FindLatestSucceededArtifactRunWithSpaceItem(ctx context.Context, projectID uuid.UUID, track models.ArtifactTrack) (*models.ArtifactRun, error)

	// ---------- Cards UA space documents (project_space_items/_revisions/_blobs) ----------

	// FindProfileArtifactDocumentRow returns the latest artifact_runs-linked
	// profile document row for projectID (zero-value row with
	// row.ItemID == uuid.Nil when none exists — Scan does not error on no
	// rows).
	FindProfileArtifactDocumentRow(ctx context.Context, projectID uuid.UUID) (cardsUaSpaceDocumentRow, error)

	// FindProfileCardSpaceDocumentRow returns the latest profile-role space
	// document row for projectID (zero-value row with row.ItemID ==
	// uuid.Nil when none exists).
	FindProfileCardSpaceDocumentRow(ctx context.Context, projectID uuid.UUID) (cardsUaSpaceDocumentRow, error)

	// FindSpaceDocumentRows returns up to limit non-profile space document
	// rows for projectID. When artifactVersionPrefix is non-empty, rows are
	// scoped to that "artifacts/<version>/" prefix (or non-artifacts
	// paths); otherwise, when excludeArtifactsPrefix is true, all
	// "artifacts/" paths are excluded; otherwise no extra path filter is
	// applied. Mirrors loadCardsUaSpaceDocumentRows's dynamic query exactly.
	FindSpaceDocumentRows(ctx context.Context, projectID uuid.UUID, limit int, artifactVersionPrefix string, excludeArtifactsPrefix bool) ([]cardsUaSpaceDocumentRow, error)
}
