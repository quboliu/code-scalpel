package diagramparadigm

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// Repository abstracts the persistence operations Service needs, decoupling
// diagram-paradigm business logic from the concrete GORM/database driver.
// Errors are passed through unwrapped from the underlying store (callers
// still match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound)).
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories (job/label/project/generation/workspace/studio/
// diagramset/artifact/observability/doccollection). Every call site in this
// package passes context.Background() — that reproduces the exact pre-seam
// behavior: none of Service's methods ever called .WithContext(ctx) on the
// underlying *gorm.DB (not even DistillParadigm, whose ctx param is used only
// for the LLM call), so GORM already defaulted to context.Background() on
// every query.
type Repository interface {
	// WithinTx runs fn against a Repository bound to a single database
	// transaction: fn's writes commit only if it returns nil, and roll back
	// otherwise. Used by CreateParadigm / CreateParadigmVersion /
	// PublishParadigm / UnpublishParadigm / ForkParadigm / DistillParadigm,
	// whose multi-step writes (template + version + pointer update) must be
	// atomic.
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	// ---------- DiagramTemplate ----------

	// FindVisibleTemplate loads a non-archived template visible to userID
	// (owner OR public-with-published-version), scoped via
	// assets.Scope.Visible(userID).PublishedOnly(). Used by the read path
	// (GetParadigm) and the binding path (bindVisibleTemplate).
	FindVisibleTemplate(ctx context.Context, userID, templateID uuid.UUID) (*models.DiagramTemplate, error)

	// FindMutableTemplate loads an active template visible to userID (no
	// PublishedOnly restriction — owner drafts included). Caller
	// (findMutableTemplate) still runs assets.CanMutate itself.
	FindMutableTemplate(ctx context.Context, userID, templateID uuid.UUID) (*models.DiagramTemplate, error)

	// FindActiveTemplateByID loads an active template by id with no
	// scope/visibility filter. Used by ForkParadigm's source lookup, which
	// applies its own public/published checks afterward.
	FindActiveTemplateByID(ctx context.Context, id uuid.UUID) (*models.DiagramTemplate, error)

	// FindNonArchivedTemplateByID loads a template by id excluding archived
	// rows, with no scope filter. Used by LoadBoundParadigmBody /
	// LoadParadigmVersionBody's live-template lookup.
	FindNonArchivedTemplateByID(ctx context.Context, id uuid.UUID) (*models.DiagramTemplate, error)

	// ListVisibleTemplates returns non-archived templates visible to userID
	// (owner OR public-with-published-version), optionally filtered by
	// filter.Engine / filter.Query, ordered by engine/visibility/name, plus
	// the total matching count.
	ListVisibleTemplates(ctx context.Context, userID uuid.UUID, filter ParadigmListFilter) ([]models.DiagramTemplate, int64, error)

	// CreateTemplate inserts a new diagram template row.
	CreateTemplate(ctx context.Context, row *models.DiagramTemplate) error

	// UpdateTemplateFields applies a partial update to the template
	// identified by row's primary key, with no additional scope filter (the
	// caller has already loaded+authorized row).
	UpdateTemplateFields(ctx context.Context, row *models.DiagramTemplate, updates map[string]any) error

	// CountTemplatesBySlug counts templates whose slug exactly matches
	// candidate. Used by uniqueSlug's collision probing.
	CountTemplatesBySlug(ctx context.Context, candidate string) (int64, error)

	// FindActiveForkID delegates to assets.ExistingActiveForkID, reporting an
	// existing non-archived fork of srcID owned by userID, if any.
	FindActiveForkID(ctx context.Context, opts assets.ForkGuardOptions, userID, srcID uuid.UUID) (*uuid.UUID, error)

	// PublishTemplatePointer freezes row's default version as the published
	// pointer (assets.PublishPointer), flipping visibility to public.
	PublishTemplatePointer(ctx context.Context, userID, id uuid.UUID) error

	// UnpublishTemplatePointer clears the published pointer (assets.
	// UnpublishPointer), flipping visibility back to private.
	UnpublishTemplatePointer(ctx context.Context, userID, id uuid.UUID) error

	// ---------- DiagramTemplateVersion ----------

	// ListTemplateVersions returns every version of templateID, newest
	// version_no first.
	ListTemplateVersions(ctx context.Context, templateID uuid.UUID) ([]models.DiagramTemplateVersion, error)

	// FindActiveVersion loads an active version by id with no template
	// scope. Used by binding lookups (findVisibleTemplateVersionByID,
	// LoadBoundParadigmBody, LoadParadigmVersionBody).
	FindActiveVersion(ctx context.Context, versionID uuid.UUID) (*models.DiagramTemplateVersion, error)

	// FindActiveVersionInTemplate loads an active version scoped to its
	// parent template id. Used by defaultTemplateVersion /
	// publishedTemplateVersion / UpgradeDiagramParadigmBinding.
	FindActiveVersionInTemplate(ctx context.Context, versionID, templateID uuid.UUID) (*models.DiagramTemplateVersion, error)

	// FindLatestActiveVersion loads the newest active version of templateID
	// (by version_no). Fallback path when DefaultVersionID is unset/stale.
	FindLatestActiveVersion(ctx context.Context, templateID uuid.UUID) (*models.DiagramTemplateVersion, error)

	// CountActiveVersionInTemplate counts active versions matching
	// (versionID, templateID). Used by SetParadigmDefaultVersion's
	// existence guard.
	CountActiveVersionInTemplate(ctx context.Context, versionID, templateID uuid.UUID) (int64, error)

	// CountActiveTemplateVersions counts active versions of templateID.
	// Used by toListItem's versions_count field.
	CountActiveTemplateVersions(ctx context.Context, templateID uuid.UUID) (int64, error)

	// MaxTemplateVersionNo returns COALESCE(MAX(version_no), 0) across
	// templateID's versions.
	MaxTemplateVersionNo(ctx context.Context, templateID uuid.UUID) (int, error)

	// CreateTemplateVersion inserts a new immutable version row.
	CreateTemplateVersion(ctx context.Context, version *models.DiagramTemplateVersion) error

	// ---------- Cross-domain: DiagramSet (bind target) ----------

	// FindDiagramSetByID loads a diagram set by id with no scope/preload
	// applied. Used by findOwnedDiagramSet (ownership re-checked by caller)
	// and loadAndValidateSourceDiagrams (distill source lookup).
	FindDiagramSetByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error)

	// FindDiagramSetBindingColumns loads only the columns
	// LoadBoundParadigmBody needs (id, owner_id, engine,
	// bound_diagram_template_version_id, bound_paradigm_body_snapshot,
	// bound_paradigm_snapshot_engine).
	FindDiagramSetBindingColumns(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error)

	// UpdateDiagramSetFields applies a partial update to the diagram set
	// identified by row's primary key. Used by Set/Upgrade/Unbind's write
	// of the bound_* columns.
	UpdateDiagramSetFields(ctx context.Context, row *models.DiagramSet, updates map[string]any) error

	// ---------- Skills (distiller prompt resolution) ----------

	// FindEngineSkill loads the active draw-target skill for engine (used to
	// frame the distiller prompt's capability boundary).
	FindEngineSkill(ctx context.Context, engine string) (*models.Skill, error)

	// FindDistillerSkill loads the active "diagram_paradigm_distiller"
	// freeform skill, if configured.
	FindDistillerSkill(ctx context.Context) (*models.Skill, error)
}

// ParadigmListFilter narrows ListVisibleTemplates. Empty fields impose no
// filter.
type ParadigmListFilter struct {
	Engine string
	Query  string
}
