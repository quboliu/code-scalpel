package paradigm

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a paradigm repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) WithinTx(ctx context.Context, fn func(tx Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return fn(&gormRepository{db: tx})
	})
}

func (r *gormRepository) CreateParadigm(ctx context.Context, row *models.Paradigm) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) FindOwnedParadigm(ctx context.Context, ownerID, paradigmID uuid.UUID) (*models.Paradigm, error) {
	var row models.Paradigm
	if err := r.db.WithContext(ctx).
		Where("id = ? AND owner_id = ?", paradigmID, ownerID).
		First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *gormRepository) FindOwnedParadigmForUpdate(ctx context.Context, ownerID, paradigmID uuid.UUID) (*models.Paradigm, error) {
	var row models.Paradigm
	if err := r.db.WithContext(ctx).
		Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("id = ? AND owner_id = ?", paradigmID, ownerID).
		First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// FindPipelineSystemParadigmForUpdate returns only the extractor-owned system
// identity. A system row linked manually is deliberately not a pipeline update
// target.
func (r *gormRepository) FindPipelineSystemParadigmForUpdate(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (*models.Paradigm, error) {
	var row models.Paradigm
	err := r.db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).
		Table("paradigms AS p").
		Select("p.*").
		Joins("JOIN paradigm_asset_links AS l ON l.paradigm_id = p.id").
		Where("p.owner_id = ? AND p.origin = ? AND l.asset_kind = ? AND l.asset_id = ? AND l.link_origin = ?",
			ownerID, models.ParadigmOriginSystem, assetKind, assetID, models.ParadigmLinkOriginAuto).
		Order("p.updated_at DESC, p.id ASC").
		Limit(1).
		Scan(&row).Error
	if err != nil {
		return nil, err
	}
	if row.ID == uuid.Nil {
		return nil, gorm.ErrRecordNotFound
	}
	return &row, nil
}

// FindVisibleParadigm 是读路径可见性：owned OR public。
// 202607160953 收编对等：旧写作范式的平台模板是 public 全员可见（visibleTemplatesQuery），
// 汲取迁移进统一体系后读路径必须保持该语义；写路径仍走 FindOwnedParadigm* 严格 owner。
func (r *gormRepository) FindVisibleParadigm(ctx context.Context, userID, paradigmID uuid.UUID) (*models.Paradigm, error) {
	var row models.Paradigm
	if err := r.db.WithContext(ctx).
		Where("id = ? AND (owner_id = ? OR visibility = ?)", paradigmID, userID, models.ParadigmVisibilityPublic).
		First(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *gormRepository) ListVisibleParadigms(ctx context.Context, userID uuid.UUID, filter ParadigmListFilter) ([]models.Paradigm, error) {
	query := r.db.WithContext(ctx).Model(&models.Paradigm{}).
		Where("(owner_id = ? OR visibility = ?)", userID, models.ParadigmVisibilityPublic)
	if filter.TargetKind != "" {
		query = query.Where("target_kind = ?", filter.TargetKind)
	}
	if filter.Origin != "" {
		query = query.Where("origin = ?", filter.Origin)
	}

	var rows []models.Paradigm
	if err := query.Order("updated_at DESC, id ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) UpdateOwnedParadigmFields(ctx context.Context, ownerID, paradigmID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.Paradigm{}).
		Where("id = ? AND owner_id = ?", paradigmID, ownerID).
		Updates(updates).Error
}

func (r *gormRepository) DeleteOwnedParadigm(ctx context.Context, ownerID, paradigmID uuid.UUID) (int64, error) {
	result := r.db.WithContext(ctx).
		Where("id = ? AND owner_id = ?", paradigmID, ownerID).
		Delete(&models.Paradigm{})
	return result.RowsAffected, result.Error
}

func (r *gormRepository) MaxVersionNo(ctx context.Context, paradigmID uuid.UUID) (int, error) {
	var maxVersion int
	if err := r.db.WithContext(ctx).Model(&models.ParadigmVersion{}).
		Where("paradigm_id = ?", paradigmID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error; err != nil {
		return 0, err
	}
	return maxVersion, nil
}

func (r *gormRepository) CreateVersion(ctx context.Context, row *models.ParadigmVersion) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) ListVersions(ctx context.Context, paradigmID uuid.UUID) ([]models.ParadigmVersion, error) {
	var rows []models.ParadigmVersion
	if err := r.db.WithContext(ctx).
		Where("paradigm_id = ?", paradigmID).
		Order("version_no DESC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) DeleteVersionsByParadigm(ctx context.Context, paradigmID uuid.UUID) error {
	return r.db.WithContext(ctx).
		Where("paradigm_id = ?", paradigmID).
		Delete(&models.ParadigmVersion{}).Error
}

func (r *gormRepository) CountLink(ctx context.Context, paradigmID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.ParadigmAssetLink{}).
		Where("paradigm_id = ? AND asset_kind = ? AND asset_id = ?", paradigmID, assetKind, assetID).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CreateLink(ctx context.Context, row *models.ParadigmAssetLink) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) DeleteLink(ctx context.Context, paradigmID, linkID uuid.UUID) (int64, error) {
	result := r.db.WithContext(ctx).
		Where("id = ? AND paradigm_id = ?", linkID, paradigmID).
		Delete(&models.ParadigmAssetLink{})
	return result.RowsAffected, result.Error
}

func (r *gormRepository) ListLinksByParadigm(ctx context.Context, paradigmID uuid.UUID) ([]models.ParadigmAssetLink, error) {
	var rows []models.ParadigmAssetLink
	if err := r.db.WithContext(ctx).
		Where("paradigm_id = ?", paradigmID).
		Order("created_at DESC, id ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) DeleteLinksByParadigm(ctx context.Context, paradigmID uuid.UUID) error {
	return r.db.WithContext(ctx).
		Where("paradigm_id = ?", paradigmID).
		Delete(&models.ParadigmAssetLink{}).Error
}

func (r *gormRepository) ListParadigmsByAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) ([]models.Paradigm, error) {
	var rows []models.Paradigm
	if err := r.db.WithContext(ctx).Table("paradigms AS p").
		Select("p.*").
		Joins("JOIN paradigm_asset_links AS l ON l.paradigm_id = p.id").
		Where("p.owner_id = ? AND l.asset_kind = ? AND l.asset_id = ?", ownerID, assetKind, assetID).
		Order("p.updated_at DESC, p.id ASC").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) FindLatestExtractionJobByAsset(ctx context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (*models.ParadigmExtractionJob, error) {
	var row models.ParadigmExtractionJob
	err := r.db.WithContext(ctx).
		Where("asset_kind = ? AND asset_id = ?", assetKind, assetID).
		Order("created_at DESC, id DESC").
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *gormRepository) CountOwnedAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (int64, error) {
	var model any
	switch assetKind {
	case models.ParadigmAssetKindCodeset:
		model = &models.Project{}
	case models.ParadigmAssetKindDocument:
		model = &models.Document{}
	case models.ParadigmAssetKindDiagram:
		model = &models.DiagramSet{}
	default:
		return 0, fmt.Errorf("unsupported paradigm asset kind %q", assetKind)
	}

	var count int64
	if err := r.db.WithContext(ctx).Model(model).
		Where("id = ? AND owner_id = ?", assetID, ownerID).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) LoadOwnedDraftAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (DraftAssetSource, error) {
	switch assetKind {
	case models.ParadigmAssetKindCodeset:
		var row models.Project
		if err := r.db.WithContext(ctx).Select("id", "owner_id", "name", "description", "language").
			Where("id = ? AND owner_id = ?", assetID, ownerID).First(&row).Error; err != nil {
			return DraftAssetSource{}, mapDraftAssetError(err)
		}
		profileSummary, err := r.loadCodesetProfileSummary(ctx, row.ID)
		if err != nil {
			return DraftAssetSource{}, err
		}
		var body strings.Builder
		fmt.Fprintf(&body, "codeset 名称：%s\n", strings.TrimSpace(row.Name))
		if strings.TrimSpace(row.Language) != "" {
			fmt.Fprintf(&body, "主要语言：%s\n", strings.TrimSpace(row.Language))
		}
		if profileSummary != "" {
			fmt.Fprintf(&body, "项目画像摘要：%s\n", profileSummary)
		} else if strings.TrimSpace(row.Description) != "" {
			fmt.Fprintf(&body, "项目元数据摘要：%s\n", strings.TrimSpace(row.Description))
		}
		return DraftAssetSource{AssetKind: assetKind, ID: row.ID, Title: row.Name, Body: body.String()}, nil
	case models.ParadigmAssetKindDocument:
		var row models.Document
		if err := r.db.WithContext(ctx).Select("id", "owner_id", "title", "content", "markdown").
			Where("id = ? AND owner_id = ?", assetID, ownerID).First(&row).Error; err != nil {
			return DraftAssetSource{}, mapDraftAssetError(err)
		}
		body := strings.TrimSpace(row.Markdown)
		if body == "" {
			body = strings.TrimSpace(row.Content)
		}
		return DraftAssetSource{AssetKind: assetKind, ID: row.ID, Title: row.Title, Body: body}, nil
	case models.ParadigmAssetKindDiagram:
		var row models.DiagramSet
		if err := r.db.WithContext(ctx).Select("id", "owner_id", "name", "source", "engine").
			Where("id = ? AND owner_id = ?", assetID, ownerID).First(&row).Error; err != nil {
			return DraftAssetSource{}, mapDraftAssetError(err)
		}
		return DraftAssetSource{AssetKind: assetKind, ID: row.ID, Title: row.Name, Body: row.Source, Engine: strings.TrimSpace(row.Engine)}, nil
	default:
		return DraftAssetSource{}, fmt.Errorf("%w: invalid asset_kind %q", ErrInvalidRequest, assetKind)
	}
}

// loadCodesetProfileSummary reads the user-visible project-profile artifact
// when one exists. A codeset may legitimately not have completed its profile
// pipeline yet; that state falls back to project metadata instead of making a
// hand-authored draft impossible.
func (r *gormRepository) loadCodesetProfileSummary(ctx context.Context, projectID uuid.UUID) (string, error) {
	var content string
	err := r.db.WithContext(ctx).Table("project_space_profile_groups AS g").
		Select("r.content_text").
		Joins("JOIN project_space_revisions AS r ON r.id = COALESCE(g.zh_revision_id, g.en_revision_id)").
		Where("g.project_id = ?", projectID).
		Take(&content).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(content), nil
}

func mapDraftAssetError(err error) error {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrAssetNotFound
	}
	return err
}
