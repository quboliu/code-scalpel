package diagramset

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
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

// FindByID loads a diagram set by id with no scope/preload applied.
func (r *gormRepository) FindByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	if err := r.db.WithContext(ctx).First(&row, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *gormRepository) IsPlatformOwner(ctx context.Context, ownerID uuid.UUID) (bool, error) {
	if ownerID == uuid.Nil {
		return false, nil
	}
	var user models.User
	if err := r.db.WithContext(ctx).Select("id").Where("id = ? AND email = ?", ownerID, assetcore.PlatformAccountEmail).First(&user).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// FindVisibleByID loads a diagram set by id with Tags preloaded and visible scope.
func (r *gormRepository) FindVisibleByID(ctx context.Context, userID, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	if err := r.db.WithContext(ctx).
		Preload("Tags").Where("id = ?", id).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// FindPublicByID loads a public diagram set by id with Tags preloaded.
func (r *gormRepository) FindPublicByID(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	if err := r.db.WithContext(ctx).
		Preload("Tags").Where("id = ?", id).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Public().Gorm()).
		First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// FindThumbnailRef loads the thumbnail reference columns under the caller's scope.
func (r *gormRepository) FindThumbnailRef(ctx context.Context, userID, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	query := r.db.WithContext(ctx).Select("thumbnail", "thumbnail_status").Where("id = ?", id)
	if userID == uuid.Nil {
		query = query.Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Public().Gorm()).
			Where("published_version_id IS NULL")
	} else {
		query = query.Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
	}
	if err := query.First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// ListDiagramSets returns a filtered, paginated page of diagram sets plus count.
func (r *gormRepository) ListDiagramSets(ctx context.Context, userID uuid.UUID, filter ListFilter) ([]models.DiagramSet, int64, error) {
	db := r.db.WithContext(ctx)
	var query *gorm.DB
	switch filter.Scope {
	case "public":
		query = db.Model(&models.DiagramSet{}).Preload("Tags").
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Public().Gorm())
	case "mine":
		query = db.Model(&models.DiagramSet{}).Preload("Tags").
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Where("source_kind <> ?", models.DiagramSourceBuiltin)
	default:
		query = db.Model(&models.DiagramSet{}).Preload("Tags").
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
	}
	if filter.Engine != "" {
		query = query.Where("engine = ?", filter.Engine)
	}
	if filter.SourceKind != "" {
		query = query.Where("source_kind = ?", filter.SourceKind)
	}
	if filter.Query != "" {
		pattern := "%" + filter.Query + "%"
		query = query.Where("(name ILIKE ? OR description ILIKE ?)", pattern, pattern)
	}
	if len(filter.Tags) > 0 {
		sub := db.Model(&models.DiagramTag{}).
			Select("diagram_id").
			Where("tag IN ?", filter.Tags).
			Group("diagram_id").
			Having("COUNT(DISTINCT tag) = ?", len(filter.Tags))
		query = query.Where("id IN (?)", sub)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var rows []models.DiagramSet
	offset := (filter.Page - 1) * filter.PageSize
	if err := query.Order("updated_at DESC").
		Offset(offset).Limit(filter.PageSize).
		Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListOwnedDiagramSetsForStudio returns owner-scoped non-builtin diagrams.
func (r *gormRepository) ListOwnedDiagramSetsForStudio(ctx context.Context, userID uuid.UUID, filter StudioListFilter) ([]models.DiagramSet, error) {
	if filter.IDs != nil && len(filter.IDs) == 0 {
		return []models.DiagramSet{}, nil
	}

	query := r.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("source_kind <> ?", models.DiagramSourceBuiltin)

	if filter.IDs != nil {
		query = query.Where("id IN ?", filter.IDs)
	}

	if q := strings.TrimSpace(filter.Query); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

	switch filter.Status {
	case "draft":
		query = query.Where("published_version_id IS NULL")
	case "published":
		query = query.Where("published_version_id IS NOT NULL")
	}

	var rows []models.DiagramSet
	if err := query.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListDiagramSetsByIDs returns visible diagram sets by id with Tags preloaded.
func (r *gormRepository) ListDiagramSetsByIDs(ctx context.Context, userID uuid.UUID, ids []uuid.UUID) ([]models.DiagramSet, error) {
	var rows []models.DiagramSet
	query := r.db.WithContext(ctx).Preload("Tags").Where("id IN ?", ids).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
	if err := query.Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// CreateDiagramSet inserts a new diagram set row.
func (r *gormRepository) CreateDiagramSet(ctx context.Context, row *models.DiagramSet) error {
	return r.db.WithContext(ctx).Create(row).Error
}

// UpdateDiagramSetFields applies a partial update to row's primary key.
func (r *gormRepository) UpdateDiagramSetFields(ctx context.Context, row *models.DiagramSet, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(row).Updates(updates).Error
}

// UpdateOwnedDiagramSetFields applies a partial owner-scoped update.
func (r *gormRepository) UpdateOwnedDiagramSetFields(ctx context.Context, userID, id uuid.UUID, updates map[string]any) (int64, error) {
	result := r.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Where("id = ?", id).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		Updates(updates)
	if result.Error != nil {
		return 0, result.Error
	}
	return result.RowsAffected, nil
}

// DeleteDiagramSet deletes an owner-scoped diagram set.
func (r *gormRepository) DeleteDiagramSet(ctx context.Context, userID, id uuid.UUID) (int64, error) {
	result := r.db.WithContext(ctx).Where("id = ?", id).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		Delete(&models.DiagramSet{})
	if result.Error != nil {
		return 0, result.Error
	}
	return result.RowsAffected, nil
}

// LockDiagramSetForUpdate loads a diagram set row with SELECT ... FOR UPDATE.
func (r *gormRepository) LockDiagramSetForUpdate(ctx context.Context, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	if err := r.db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).
		First(&row, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// FindActiveForkID reports an existing active fork for srcID owned by userID.
func (r *gormRepository) FindActiveForkID(ctx context.Context, opts assets.ForkGuardOptions, userID, srcID uuid.UUID) (*uuid.UUID, error) {
	return assets.ExistingActiveForkID(r.db.WithContext(ctx), opts, userID, srcID)
}

// ListVersionsByIDs loads diagram set versions by id.
func (r *gormRepository) ListVersionsByIDs(ctx context.Context, ids []uuid.UUID) ([]models.DiagramSetVersion, error) {
	var versions []models.DiagramSetVersion
	if err := r.db.WithContext(ctx).Where("id IN ?", ids).Find(&versions).Error; err != nil {
		return nil, err
	}
	return versions, nil
}

// ListDiagramSetVersions returns versions for a diagram set newest first.
func (r *gormRepository) ListDiagramSetVersions(ctx context.Context, diagramSetID uuid.UUID, onlyVersionID *uuid.UUID) ([]models.DiagramSetVersion, error) {
	query := r.db.WithContext(ctx).Where("diagram_set_id = ?", diagramSetID)
	if onlyVersionID != nil {
		query = query.Where("id = ?", *onlyVersionID)
	}
	var versions []models.DiagramSetVersion
	if err := query.
		Order("version_no DESC").
		Find(&versions).Error; err != nil {
		return nil, err
	}
	return versions, nil
}

// FindVersionByIDAndDiagramSet loads one version scoped to its parent diagram set.
func (r *gormRepository) FindVersionByIDAndDiagramSet(ctx context.Context, versionID, diagramSetID uuid.UUID) (*models.DiagramSetVersion, error) {
	var version models.DiagramSetVersion
	if err := r.db.WithContext(ctx).Where("id = ? AND diagram_set_id = ?", versionID, diagramSetID).
		First(&version).Error; err != nil {
		return nil, err
	}
	return &version, nil
}

// FindVersionByDiagramSetAndNo loads the version matching diagram set and number.
func (r *gormRepository) FindVersionByDiagramSetAndNo(ctx context.Context, diagramSetID uuid.UUID, versionNo int) (*models.DiagramSetVersion, error) {
	var version models.DiagramSetVersion
	if err := r.db.WithContext(ctx).Where("diagram_set_id = ? AND version_no = ?", diagramSetID, versionNo).
		First(&version).Error; err != nil {
		return nil, err
	}
	return &version, nil
}

// MaxVersionNo returns COALESCE(MAX(version_no), 0) for diagramSetID.
func (r *gormRepository) MaxVersionNo(ctx context.Context, diagramSetID uuid.UUID) (int, error) {
	var maxVersionNo int
	if err := r.db.WithContext(ctx).Model(&models.DiagramSetVersion{}).
		Where("diagram_set_id = ?", diagramSetID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersionNo).Error; err != nil {
		return 0, err
	}
	return maxVersionNo, nil
}

// ClearDefaultVersion unsets is_default on every version of diagramSetID.
func (r *gormRepository) ClearDefaultVersion(ctx context.Context, diagramSetID uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&models.DiagramSetVersion{}).
		Where("diagram_set_id = ?", diagramSetID).
		Update("is_default", false).Error
}

// CreateDiagramSetVersion inserts a new immutable version row.
func (r *gormRepository) CreateDiagramSetVersion(ctx context.Context, version *models.DiagramSetVersion) error {
	return r.db.WithContext(ctx).Create(version).Error
}

// DeleteUserTags removes user-namespace tags for a diagram.
func (r *gormRepository) DeleteUserTags(ctx context.Context, diagramID uuid.UUID) error {
	return r.db.WithContext(ctx).Where("diagram_id = ? AND namespace = ?", diagramID, models.DiagramTagUser).
		Delete(&models.DiagramTag{}).Error
}

// CreateDiagramTag inserts a single tag row.
func (r *gormRepository) CreateDiagramTag(ctx context.Context, tag *models.DiagramTag) error {
	return r.db.WithContext(ctx).Create(tag).Error
}

// FindStyleEmbeddingByDiagramID loads the style embedding scoped to visible diagram sets.
func (r *gormRepository) FindStyleEmbeddingByDiagramID(ctx context.Context, userID, refID uuid.UUID, model string) (*models.DiagramEmbedding, error) {
	var ref models.DiagramEmbedding
	scopeSQL, scopeArgs := assets.ScopeFor(assets.ScopeColumns{Table: "ds", PublicValue: models.VisibilityPublic}).Visible(userID).Clause()
	if err := r.db.WithContext(ctx).Model(&models.DiagramEmbedding{}).
		Joins("JOIN diagram_sets ds ON ds.id = diagram_embeddings.diagram_id").
		Where("diagram_embeddings.diagram_id = ? AND diagram_embeddings.kind = ? AND diagram_embeddings.model = ?",
			refID, models.DiagramEmbeddingStyle, model).
		Where(scopeSQL, scopeArgs...).
		First(&ref).Error; err != nil {
		return nil, err
	}
	return &ref, nil
}

// VectorSearch runs the pgvector cosine-distance search over visible diagrams.
func (r *gormRepository) VectorSearch(ctx context.Context, userID uuid.UUID, kind models.DiagramEmbeddingKind, model string, qv pgvector.Vector, engine string, limit int) ([]vectorHit, error) {
	var hits []vectorHit
	scopeSQL, scopeArgs := assets.ScopeFor(assets.ScopeColumns{Table: "ds", PublicValue: models.VisibilityPublic}).Visible(userID).Clause()
	sql := `
SELECT de.diagram_id AS diagram_id,
       (de.vector <=> ?) AS distance
FROM diagram_embeddings de
JOIN diagram_sets ds ON ds.id = de.diagram_id
WHERE de.kind = ? AND de.model = ? AND ` + scopeSQL
	args := []any{qv, kind, model}
	args = append(args, scopeArgs...)
	if engine != "" {
		sql += ` AND ds.engine = ?`
		args = append(args, engine)
	}
	sql += `
ORDER BY distance ASC
LIMIT ?`
	args = append(args, limit)
	if err := r.db.WithContext(ctx).Raw(sql, args...).Scan(&hits).Error; err != nil {
		return nil, err
	}
	return hits, nil
}
