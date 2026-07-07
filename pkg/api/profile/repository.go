package profile

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operations Service needs for pprof
// profile uploads. Service depends on this interface rather than a concrete
// *gorm.DB so data-access details stay out of the profile business logic and
// can be swapped (e.g. for tests).
type Repository interface {
	// CreateProfile persists a new profile upload, populating generated
	// fields (id, timestamps) on the passed struct.
	CreateProfile(ctx context.Context, record *models.ProfileUpload) error

	// ListProfilesByProject returns projectID's profile uploads ordered by
	// created_at descending.
	ListProfilesByProject(ctx context.Context, projectID string) ([]models.ProfileUpload, error)

	// FindProfile loads the profile upload identified by (profileID,
	// projectID). Callers should use errors.Is(err, gorm.ErrRecordNotFound)
	// to detect a missing profile.
	FindProfile(ctx context.Context, profileID, projectID string) (*models.ProfileUpload, error)
}
