package generation

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations Service needs, decoupling
// generation business logic from the concrete GORM/database driver. Errors
// are passed through unwrapped from the underlying store (e.g. callers still
// match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound)).
type Repository interface {
	// CreateRun persists a new generation run row. Used by the initial
	// create, retry-clone and revision-clone flows alike.
	CreateRun(ctx context.Context, run *models.GenerationRun) error

	// GetRunWithRelations loads a run by id with its DiagramSet,
	// DiagramSetVersion and SourceJob associations preloaded.
	GetRunWithRelations(ctx context.Context, runID uuid.UUID) (*models.GenerationRun, error)

	// ListRunsByProject returns every run for projectID (same preloads as
	// GetRunWithRelations), newest first.
	ListRunsByProject(ctx context.Context, projectID uuid.UUID) ([]models.GenerationRun, error)

	// CancelRun transitions runID from pending/running to canceled, clearing
	// the error message and stamping completed_at. Returns the number of
	// rows affected (0 means the run was no longer in a cancellable state).
	CancelRun(ctx context.Context, runID uuid.UUID, completedAt time.Time) (int64, error)

	// FindArtifactByID loads a generation artifact by id.
	FindArtifactByID(ctx context.Context, artifactID uuid.UUID) (*models.GenerationArtifact, error)

	// FindProjectByID loads a project by id.
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// FindDiagramSetByID loads a diagram set by id.
	FindDiagramSetByID(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSet, error)

	// FindDiagramSetVersionByID loads a diagram set version by id.
	FindDiagramSetVersionByID(ctx context.Context, versionID uuid.UUID) (*models.DiagramSetVersion, error)

	// CountDocumentsByIDs returns how many of the given document ids exist.
	CountDocumentsByIDs(ctx context.Context, ids []uuid.UUID) (int64, error)

	// FindJobByIDAndProject loads a job scoped to a project.
	FindJobByIDAndProject(ctx context.Context, jobID, projectID uuid.UUID) (*models.Job, error)

	// FindLatestSuccessfulJobForProject returns the most recently completed
	// successful job for projectID (completed_at DESC NULLS LAST, then
	// created_at DESC).
	FindLatestSuccessfulJobForProject(ctx context.Context, projectID uuid.UUID) (*models.Job, error)
}
