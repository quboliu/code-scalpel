package diagramparadigm

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// WithinTx runs fn against a Repository bound to a single database transaction.
func (r *gormRepository) WithinTx(ctx context.Context, fn func(tx Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(txDB *gorm.DB) error {
		return fn(&gormRepository{db: txDB})
	})
}

// ---------- DiagramTemplate ----------

func (r *gormRepository) FindVisibleTemplate(ctx context.Context, userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status <> ?", templateID, models.DiagramTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&t).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *gormRepository) FindMutableTemplate(ctx context.Context, userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).Gorm()).
		First(&t).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *gormRepository) FindActiveTemplateByID(ctx context.Context, id uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status = ?", id, models.DiagramTemplateStatusActive).First(&t).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *gormRepository) FindNonArchivedTemplateByID(ctx context.Context, id uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := r.db.WithContext(ctx).First(&t, "id = ? AND status <> ?", id, models.DiagramTemplateStatusArchived).Error
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *gormRepository) ListVisibleTemplates(ctx context.Context, userID uuid.UUID, filter ParadigmListFilter) ([]models.DiagramTemplate, int64, error) {
	query := r.db.WithContext(ctx).Model(&models.DiagramTemplate{}).
		Where("status <> ?", models.DiagramTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm())

	if filter.Engine != "" {
		query = query.Where("engine = ?", filter.Engine)
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var templates []models.DiagramTemplate
	if err := query.Order("engine ASC, visibility ASC, name ASC").Find(&templates).Error; err != nil {
		return nil, 0, err
	}
	return templates, total, nil
}

func (r *gormRepository) CreateTemplate(ctx context.Context, row *models.DiagramTemplate) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) UpdateTemplateFields(ctx context.Context, row *models.DiagramTemplate, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(row).Updates(updates).Error
}

func (r *gormRepository) CountTemplatesBySlug(ctx context.Context, candidate string) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.DiagramTemplate{}).Where("slug = ?", candidate).Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) FindActiveForkID(ctx context.Context, opts assets.ForkGuardOptions, userID, srcID uuid.UUID) (*uuid.UUID, error) {
	return assets.ExistingActiveForkID(r.db.WithContext(ctx), opts, userID, srcID)
}

// diagramTemplatePublishConfig builds the assets.PublishPointer config for
// DiagramTemplate. Kept at the repository layer since assets.PublishPointer /
// UnpublishPointer operate on a raw *gorm.DB (generic helper, can't be
// expressed as a Repository interface method directly).
func diagramTemplatePublishConfig() assets.PublishPointerConfig[models.DiagramTemplate] {
	return assets.PublishPointerConfig[models.DiagramTemplate]{
		Model:        &models.DiagramTemplate{},
		PublicValue:  models.DiagramTemplateVisibilityPublic,
		PrivateValue: models.DiagramTemplateVisibilityPrivate,
		NotFound:     ErrDiagramTemplateNotFound,
		AssetID: func(row *models.DiagramTemplate) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *models.DiagramTemplate) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(tx *gorm.DB, row *models.DiagramTemplate) (uuid.UUID, map[string]any, error) {
			if row.DefaultVersionID == nil {
				return uuid.Nil, nil, ErrPublishedVersionMissing
			}
			var count int64
			if err := tx.Model(&models.DiagramTemplateVersion{}).
				Where("id = ? AND template_id = ? AND status = ?", *row.DefaultVersionID, row.ID, models.DiagramTemplateStatusActive).
				Count(&count).Error; err != nil {
				return uuid.Nil, nil, err
			}
			if count == 0 {
				return uuid.Nil, nil, ErrPublishedVersionMissing
			}
			return *row.DefaultVersionID, nil, nil
		},
	}
}

func (r *gormRepository) PublishTemplatePointer(ctx context.Context, userID, id uuid.UUID) error {
	return assets.PublishPointer(r.db.WithContext(ctx), diagramTemplatePublishConfig(), userID, id)
}

func (r *gormRepository) UnpublishTemplatePointer(ctx context.Context, userID, id uuid.UUID) error {
	return assets.UnpublishPointer(r.db.WithContext(ctx), diagramTemplatePublishConfig(), userID, id)
}

// ---------- DiagramTemplateVersion ----------

func (r *gormRepository) ListTemplateVersions(ctx context.Context, templateID uuid.UUID) ([]models.DiagramTemplateVersion, error) {
	var vs []models.DiagramTemplateVersion
	err := r.db.WithContext(ctx).Where("template_id = ?", templateID).Order("version_no DESC").Find(&vs).Error
	return vs, err
}

func (r *gormRepository) FindActiveVersion(ctx context.Context, versionID uuid.UUID) (*models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	err := r.db.WithContext(ctx).First(&v, "id = ? AND status = ?", versionID, models.DiagramTemplateStatusActive).Error
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *gormRepository) FindActiveVersionInTemplate(ctx context.Context, versionID, templateID uuid.UUID) (*models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	err := r.db.WithContext(ctx).First(&v, "id = ? AND template_id = ? AND status = ?",
		versionID, templateID, models.DiagramTemplateStatusActive).Error
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *gormRepository) FindLatestActiveVersion(ctx context.Context, templateID uuid.UUID) (*models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	err := r.db.WithContext(ctx).Where("template_id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").First(&v).Error
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *gormRepository) CountActiveVersionInTemplate(ctx context.Context, versionID, templateID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DiagramTemplateVersion{}).
		Where("id = ? AND template_id = ? AND status = ?", versionID, templateID, models.DiagramTemplateStatusActive).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CountActiveTemplateVersions(ctx context.Context, templateID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DiagramTemplateVersion{}).
		Where("template_id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) MaxTemplateVersionNo(ctx context.Context, templateID uuid.UUID) (int, error) {
	var maxVer int
	err := r.db.WithContext(ctx).Model(&models.DiagramTemplateVersion{}).
		Where("template_id = ?", templateID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVer).Error
	if err != nil {
		return 0, err
	}
	return maxVer, nil
}

func (r *gormRepository) CreateTemplateVersion(ctx context.Context, version *models.DiagramTemplateVersion) error {
	return r.db.WithContext(ctx).Create(version).Error
}

// ---------- Cross-domain: DiagramSet (bind target) ----------

func (r *gormRepository) FindDiagramSetByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error) {
	var d models.DiagramSet
	if err := r.db.WithContext(ctx).First(&d, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &d, nil
}

func (r *gormRepository) FindDiagramSetBindingColumns(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error) {
	var d models.DiagramSet
	err := r.db.WithContext(ctx).Select("id, owner_id, engine, bound_diagram_template_version_id, "+
		"bound_paradigm_body_snapshot, bound_paradigm_snapshot_engine").
		First(&d, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &d, nil
}

func (r *gormRepository) UpdateDiagramSetFields(ctx context.Context, row *models.DiagramSet, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(row).Updates(updates).Error
}

// ---------- Skills (distiller prompt resolution) ----------

func (r *gormRepository) FindEngineSkill(ctx context.Context, engine string) (*models.Skill, error) {
	var skill models.Skill
	err := r.db.WithContext(ctx).Where("target_type = ? AND config->>'engine' = ? AND status = ?",
		"draw", engine, "active").
		Order("visibility ASC").First(&skill).Error
	if err != nil {
		return nil, err
	}
	return &skill, nil
}

func (r *gormRepository) FindDistillerSkill(ctx context.Context) (*models.Skill, error) {
	var skill models.Skill
	err := r.db.WithContext(ctx).Where("slug = ? AND status = ?", "diagram_paradigm_distiller", "active").
		First(&skill).Error
	if err != nil {
		return nil, err
	}
	return &skill, nil
}
