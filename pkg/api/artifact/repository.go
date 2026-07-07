package artifact

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations Service needs, decoupling
// artifact business logic from the concrete GORM/database driver. Errors are
// passed through unwrapped from the underlying store (callers still match
// not-found conditions via errors.Is(err, gorm.ErrRecordNotFound)).
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories. Call sites in Service methods that never received a
// ctx parameter pass context.Background() — this reproduces the exact
// pre-seam behavior, since GORM already defaulted to context.Background()
// whenever .WithContext was never called.
type Repository interface {
	// FindProjectByID loads a project by id, no scope applied (the caller
	// applies assets.CanRead / authz.Can itself).
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// FindArtifactWithRelations loads an artifact by id with
	// GenerationRun, GenerationRun.DiagramSet and
	// GenerationRun.DiagramSetVersion preloaded (3-level chain, no
	// SourceJob). Used by GetArtifact / CreateFeedback / GetArtifactReport /
	// RerunTrack-adjacent read paths.
	FindArtifactWithRelations(ctx context.Context, artifactID uuid.UUID) (*models.GenerationArtifact, error)

	// ListArtifactsByProject returns a paginated page of artifacts for
	// projectID (same 3-level preload as FindArtifactWithRelations, newest
	// first) plus the total matching count.
	ListArtifactsByProject(ctx context.Context, projectID uuid.UUID, filter ListArtifactsFilter) ([]models.GenerationArtifact, int64, error)

	// FindArtifactLineageIDs runs the recursive-CTE lineage query, returning
	// every artifact id in the lineage chain rooted at the ancestor with no
	// parent, ordered by version_no then created_at ascending. Returns an
	// empty slice (not an error) when the recursive query yields no rows.
	FindArtifactLineageIDs(ctx context.Context, artifactID uuid.UUID) ([]uuid.UUID, error)

	// ListArtifactsByIDsWithRelations loads artifacts by id with
	// GenerationRun, GenerationRun.DiagramSet, GenerationRun.DiagramSetVersion
	// and GenerationRun.SourceJob preloaded (4-level chain, includes
	// SourceJob unlike FindArtifactWithRelations/ListArtifactsByProject).
	// Used by GetLineage.
	ListArtifactsByIDsWithRelations(ctx context.Context, ids []uuid.UUID) ([]models.GenerationArtifact, error)

	// ListArtifactFeedback returns every feedback row for artifactID (User
	// preloaded, newest first) plus the total count.
	ListArtifactFeedback(ctx context.Context, artifactID uuid.UUID) ([]models.GenerationFeedback, int64, error)

	// CreateArtifactFeedback inserts a new feedback row, populating
	// generated fields (id, timestamps) on the passed struct.
	CreateArtifactFeedback(ctx context.Context, feedback *models.GenerationFeedback) error

	// FindArtifactFeedbackWithUser reloads a feedback row by id with User
	// preloaded. Used right after CreateArtifactFeedback to populate the
	// response.
	FindArtifactFeedbackWithUser(ctx context.Context, feedbackID uuid.UUID) (*models.GenerationFeedback, error)

	// FindGenerationRunWithRelations loads a generation run by id with
	// DiagramSet, DiagramSetVersion and SourceJob preloaded. Used by
	// GetArtifactReport.
	FindGenerationRunWithRelations(ctx context.Context, runID uuid.UUID) (*models.GenerationRun, error)

	// ListGenerationContextItems returns every context item for
	// generationRunID, ordered by order_no then created_at ascending.
	ListGenerationContextItems(ctx context.Context, generationRunID uuid.UUID) ([]models.GenerationContextItem, error)

	// ListLexiconTerms returns a filtered, paginated page of lexicon terms
	// for projectID plus the total matching count.
	ListLexiconTerms(ctx context.Context, projectID uuid.UUID, filter ListLexiconFilter) ([]models.LexiconTerm, int64, error)

	// LexiconFacets returns the distinct non-empty scope and domain values
	// present among projectID's lexicon terms, matching the same
	// analysisVersion/entryKind filters as ListLexiconTerms, each list
	// ascending.
	LexiconFacets(ctx context.Context, projectID uuid.UUID, analysisVersion, entryKind string) (scopes []string, domains []string, err error)

	// FindLatestSucceededLexiconRun loads the most recently finished
	// succeeded lexicon-track ArtifactRun for projectID (optionally
	// filtered by analysisVersion), ordered by finished_at then updated_at
	// descending.
	FindLatestSucceededLexiconRun(ctx context.Context, projectID uuid.UUID, analysisVersion string) (*models.ArtifactRun, error)

	// FindLatestArtifactRunAnalysisVersion returns the analysis_version of
	// the most recently created ArtifactRun for projectID, or "" if none
	// exist.
	FindLatestArtifactRunAnalysisVersion(ctx context.Context, projectID uuid.UUID) (string, error)

	// ListArtifactRunsByProjectAndVersion returns every ArtifactRun for
	// projectID, optionally filtered by analysisVersion (empty = no
	// filter), ordered by track ascending.
	ListArtifactRunsByProjectAndVersion(ctx context.Context, projectID uuid.UUID, analysisVersion string) ([]models.ArtifactRun, error)

	// ListArtifactRunsByProject returns every ArtifactRun for projectID, no
	// analysis-version filter, ordered by created_at then updated_at
	// descending. Used by GetProductStatus to find each track's latest run.
	ListArtifactRunsByProject(ctx context.Context, projectID uuid.UUID) ([]models.ArtifactRun, error)

	// FindLatestCodeAnalysisJob loads the most recently created/updated
	// job_type=code_analysis Job for projectID, if any (nil, nil when
	// none exist).
	FindLatestCodeAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error)

	// FindAnalysisRunByJobID loads the AnalysisRun row for jobID, if any
	// (nil, nil when none exists).
	FindAnalysisRunByJobID(ctx context.Context, jobID uuid.UUID) (*models.AnalysisRun, error)

	// CountInflightLayoutRebuildJobs counts pending/processing
	// job_type=layout_rebuild Jobs for projectID.
	CountInflightLayoutRebuildJobs(ctx context.Context, projectID uuid.UUID) (int64, error)

	// FindLatestSuccessfulAnalysisJob loads the most recently
	// completed/created successful job_type=code_analysis Job for
	// projectID.
	FindLatestSuccessfulAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error)

	// FindArtifactRunByProjectVersionTrack loads the ArtifactRun matching
	// (projectID, analysisVersion, track), used by RerunTrack's
	// already-in-flight conflict check.
	FindArtifactRunByProjectVersionTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (*models.ArtifactRun, error)
}
