package market

import (
	"context"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// ListPublicDiagrams 返回所有 visibility=public 图集。
// 使 Market 成为公共图集的统一浏览入口（ADR 0013 R2 / ADR 0019 S3）。
// Preload Tags 以便富预览卡渲染 tag chips；engine / tag facet 过滤在此应用。
func (r *gormRepository) ListPublicDiagrams(ctx context.Context, filter ListAssetsFilter) ([]models.DiagramSet, error) {
	q := r.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Preload("Tags").
		Scopes(assets.Scope("").Public().Gorm())
	if t := filter.Query; t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	if e := filter.Engine; e != "" {
		q = q.Where("engine = ?", e)
	}
	if tag := filter.Tag; tag != "" {
		q = q.Where("id IN (SELECT diagram_id FROM diagram_tags WHERE tag = ?)", tag)
	}
	var rows []models.DiagramSet
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListPublicDocuments 返回所有已发布的文档（published_revision_id IS NOT NULL）。
// tags 以 jsonb 数组存储，tag facet 过滤用 LIKE 模糊匹配（"%\"tag\"%"）兜底，
// SQLite / PG 同构（不依赖各自的 JSON 函数）。
func (r *gormRepository) ListPublicDocuments(ctx context.Context, filter ListAssetsFilter) ([]models.Document, error) {
	q := r.db.WithContext(ctx).Model(&models.Document{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{
			PublishedPointer: "published_revision_id",
			PublicValue:      models.DocumentVisibilityPublic,
		}).Public().PublishedOnly().Gorm()).
		Where("is_archived = ?", false)
	if t := filter.Query; t != "" {
		q = q.Where("LOWER(title) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	if tag := filter.Tag; tag != "" {
		q = q.Where("tags LIKE ?", "%\""+tag+"\"%")
	}
	var rows []models.Document
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListPublicCodesets 返回 visibility=public 的代码集项目。
// codeset 的「标签」语义即语言；tag facet 在此映射到 language 列过滤。
func (r *gormRepository) ListPublicCodesets(ctx context.Context, filter ListAssetsFilter) ([]models.Project, error) {
	q := r.db.WithContext(ctx).Model(&models.Project{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Public().Gorm())
	if t := filter.Query; t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	if tag := filter.Tag; tag != "" {
		q = q.Where("language = ?", tag)
	}
	var rows []models.Project
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListPublicSkills 返回 visibility = 'public' 且 status=active 的技能。
// skill 的「标签」语义即 category；tag facet 在此映射到 category 列过滤。
func (r *gormRepository) ListPublicSkills(ctx context.Context, filter ListAssetsFilter) ([]models.Skill, error) {
	q := r.db.WithContext(ctx).Model(&models.Skill{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.SkillVisibilityPublic}).Public().Gorm()).
		Where("status = ?", models.SkillStatusActive)
	if t := filter.Query; t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	if tag := filter.Tag; tag != "" {
		q = q.Where("category = ?", tag)
	}
	var rows []models.Skill
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListPublicDiagramParadigms 返回 visibility = 'public' 且 status='active' 的图范式。
// ADR 0014 §一 Slice 4：图范式进 Market。词表已收敛为 private/public 二元，
// 平台 seed 的图范式统一 migrate 为 public，作为平台账户持有的 public 资产可被社区
// 浏览/fork，与 listPublicSkills 及 ForkParadigm（允许 fork public）对齐。
// engine facet 在此应用（图范式 engine-bound 是硬维度）。
func (r *gormRepository) ListPublicDiagramParadigms(ctx context.Context, filter ListAssetsFilter) ([]models.DiagramTemplate, error) {
	q := r.db.WithContext(ctx).Model(&models.DiagramTemplate{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Public().PublishedOnly().Gorm()).
		Where("status = ?", models.DiagramTemplateStatusActive)
	if t := filter.Query; t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	if e := filter.Engine; e != "" {
		q = q.Where("engine = ?", e)
	}
	var rows []models.DiagramTemplate
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}
