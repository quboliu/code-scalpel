package workspace

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operations Service needs for codeset
// workspace diagram-set bindings, isolating GORM behind an interface so the
// service can be reasoned about and tested without a live database.
type Repository interface {
	// ListBindings returns every diagram-set binding for (projectID, userID),
	// newest first, with DiagramSet + Version preloaded.
	ListBindings(ctx context.Context, projectID, userID uuid.UUID) ([]models.CodesetDiagramSet, error)

	// FindProjectByID loads a project by id. Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing project.
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// FindDiagramSetByID loads a diagram set by id. Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing diagram set.
	FindDiagramSetByID(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSet, error)

	// FindBinding looks up an existing (project, diagram set, user) binding.
	// Callers should use errors.Is(err, gorm.ErrRecordNotFound) to detect
	// "no existing binding" (the legal case for BindDiagramSet to proceed).
	FindBinding(ctx context.Context, projectID, diagramSetID, userID uuid.UUID) (*models.CodesetDiagramSet, error)

	// FindDefaultVersion looks up the default version of a diagram set, if
	// any. Callers should use errors.Is(err, gorm.ErrRecordNotFound) to
	// detect "no default version" (legal: bind without a version pointer).
	FindDefaultVersion(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSetVersion, error)

	// CreateBinding persists a new binding row, populating generated fields
	// (id, timestamps) on the passed struct.
	CreateBinding(ctx context.Context, binding *models.CodesetDiagramSet) error

	// LoadBindingWithRelations reloads binding (matched by binding.ID) in
	// place, populating DiagramSet + Version. Mirrors the pre-seam code's
	// best-effort reload: a lookup failure is intentionally not surfaced —
	// binding simply retains its post-Create field values, matching the
	// original behavior exactly (the reload's error was never checked).
	LoadBindingWithRelations(ctx context.Context, binding *models.CodesetDiagramSet)

	// DeleteBinding deletes the binding identified by (bindingID, userID)
	// and reports how many rows were affected (0 means "not found").
	DeleteBinding(ctx context.Context, bindingID, userID uuid.UUID) (int64, error)
}
