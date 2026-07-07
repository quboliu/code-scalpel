package market

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operations Service needs to list public
// assets across the diagram / document / codeset / skill / diagram-paradigm
// domains. Service depends on this interface rather than a concrete *gorm.DB
// so GORM query shapes (scopes, joins, LIKE filters) stay out of the
// aggregation business logic and can be swapped (e.g. for tests).
type Repository interface {
	// ListPublicDiagrams returns all visibility=public diagram sets (with
	// Tags preloaded) matching filter's query/engine/tag facets.
	ListPublicDiagrams(ctx context.Context, filter ListAssetsFilter) ([]models.DiagramSet, error)

	// ListPublicDocuments returns all published (published_revision_id IS
	// NOT NULL), non-archived documents matching filter's query/tag facets.
	ListPublicDocuments(ctx context.Context, filter ListAssetsFilter) ([]models.Document, error)

	// ListPublicCodesets returns all visibility=public projects matching
	// filter's query/tag(language) facets.
	ListPublicCodesets(ctx context.Context, filter ListAssetsFilter) ([]models.Project, error)

	// ListPublicSkills returns all visibility=public, status=active skills
	// matching filter's query/tag(category) facets.
	ListPublicSkills(ctx context.Context, filter ListAssetsFilter) ([]models.Skill, error)

	// ListPublicDiagramParadigms returns all visibility=public, status=active
	// diagram templates matching filter's query/engine facets.
	ListPublicDiagramParadigms(ctx context.Context, filter ListAssetsFilter) ([]models.DiagramTemplate, error)
}
