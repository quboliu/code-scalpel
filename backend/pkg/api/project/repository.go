package project

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ProjectQueryFilter narrows the result of Repository.FindForOwner beyond
// simple owner/public visibility. It mirrors the WHERE clauses that
// Service.ListWithFilter used to build directly against *gorm.DB before the
// repository seam was introduced. Pagination and any filter that depends on
// derived metadata (language, framework, status, entity counts, ...) are
// still applied by the service on top of the returned rows.
type ProjectQueryFilter struct {
	OwnerID       uuid.UUID
	IncludePublic bool
	Q             string
	Visibilities  []string
	SourceTypes   []string
}

// Repository abstracts the persistence operations the project service
// needs, isolating GORM (and any future storage engine) behind an interface
// so the service can be reasoned about and tested without a live database.
type Repository interface {
	// Create inserts a new project row, populating project.ID and the
	// timestamp fields on success.
	Create(ctx context.Context, project *models.Project) error

	// FindByID loads a project by primary key. Callers are responsible for
	// translating a not-found error the same way the pre-seam code did.
	FindByID(ctx context.Context, id uuid.UUID) (*models.Project, error)

	// FindForOwner returns the projects visible to filter.OwnerID given the
	// scope/search/visibility/source-type constraints.
	FindForOwner(ctx context.Context, filter ProjectQueryFilter) ([]models.Project, error)

	// UpdateFields applies a partial column update to the project with the
	// given ID.
	UpdateFields(ctx context.Context, id uuid.UUID, updates map[string]interface{}) error

	// Delete soft-deletes the project with the given ID.
	Delete(ctx context.Context, id uuid.UUID) error

	// FindJobsByProjectIDs returns jobs of jobType for the given project
	// IDs, ordered newest-first per project.
	FindJobsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID, jobType models.JobType) ([]models.Job, error)

	// FindFingerprintsByProjectIDs returns per-file language fingerprints
	// for the given project IDs.
	FindFingerprintsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID) ([]models.ProjectFileFingerprint, error)

	// FindInsightSnapshotsByProjectIDs returns graph insight snapshots for
	// the given project IDs, ordered newest-first per project.
	FindInsightSnapshotsByProjectIDs(ctx context.Context, projectIDs []uuid.UUID) ([]models.GraphInsightSnapshot, error)
}
