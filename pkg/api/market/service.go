package market

import (
	"sort"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Service aggregates public assets from all users into the Market community view.
//
// MVP 取舍：跨类型内存合并 + 分页。每次查询走各类型 public 谓词，在内存中合并排序
// 后再切页。大数据量下可后续升级为 Market 专属读模型（物化视图 / 搜索索引）。
type Service struct {
	db *gorm.DB
}

// NewService creates a Market aggregation service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ListAssets returns community public assets across all users.
func (s *Service) ListAssets(filter ListAssetsFilter) (ListAssetsResult, error) {
	filter = normalizeListAssetsFilter(filter)

	assets := make([]Asset, 0)

	// ── Diagrams ──────────────────────────────────────────────────────────────
	// Market 展示所有 public 图集：平台 seed 的 builtin 示例库 + 用户已发布图集。
	// ADR 0013 R2：builtin = public 且平台账户持有，公共浏览统一落在 Market（不单列
	// 一档「公共只读库」）。谓词与 diagramset.publicScopeWhere 同构。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagram {
		rows, err := s.listPublicDiagrams(filter.Query)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, diagramToAsset(&rows[i]))
		}
	}

	// ── Documents ─────────────────────────────────────────────────────────────
	// 使用 doccollection 的 published_revision_id IS NOT NULL 谓词。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDoc {
		rows, err := s.listPublicDocuments(filter.Query)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, documentToAsset(&rows[i]))
		}
	}

	// ── Codesets ──────────────────────────────────────────────────────────────
	// visibility = 'public' 的 projects（projects 表，models.VisibilityPublic）。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeCodeset {
		rows, err := s.listPublicCodesets(filter.Query)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, codesetToAsset(&rows[i]))
		}
	}

	// ── Skills ────────────────────────────────────────────────────────────────
	// visibility IN ('public', 'system') AND status = 'active'。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeSkill {
		rows, err := s.listPublicSkills(filter.Query)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, skillToAsset(&rows[i]))
		}
	}

	// ── Diagram Paradigms ─────────────────────────────────────────────────────
	// visibility IN ('public','system')（ADR 0014 §一 Slice 4）。
	// 平台 seed 的 system 图范式作为平台持有的 public 资产上架 Market，
	// 与 builtin 图（diagramset.publicScopeWhere）、system skill（listPublicSkills）一致。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagramParadigm {
		rows, err := s.listPublicDiagramParadigms(filter.Query)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, diagramParadigmToAsset(&rows[i]))
		}
	}

	// 统一按 updated_at 降序排序，同时用 created_at 和 id 做稳定打破平局。
	sort.SliceStable(assets, func(i, j int) bool {
		if assets[i].UpdatedAt.Equal(assets[j].UpdatedAt) {
			if assets[i].CreatedAt.Equal(assets[j].CreatedAt) {
				return assets[i].ID < assets[j].ID
			}
			return assets[i].CreatedAt.After(assets[j].CreatedAt)
		}
		return assets[i].UpdatedAt.After(assets[j].UpdatedAt)
	})

	total := int64(len(assets))
	start := (filter.Page - 1) * filter.PageSize
	if start >= len(assets) {
		assets = []Asset{}
	} else {
		end := start + filter.PageSize
		if end > len(assets) {
			end = len(assets)
		}
		assets = assets[start:end]
	}

	return ListAssetsResult{
		Items:    assets,
		Total:    total,
		Page:     filter.Page,
		PageSize: filter.PageSize,
	}, nil
}

// listPublicDiagrams 返回所有 public 图集：平台 seed 的 builtin 示例库 + 用户已发布图集。
// 谓词与 diagramset.publicScopeWhere 同构（builtin OR published_version_no IS NOT NULL），
// 使 Market 成为公共图集的统一浏览入口（ADR 0013 R2）。
func (s *Service) listPublicDiagrams(query string) ([]models.DiagramSet, error) {
	q := s.db.Model(&models.DiagramSet{}).
		Where("source_kind = ? OR published_version_no IS NOT NULL", models.DiagramSourceBuiltin)
	if t := strings.TrimSpace(query); t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	var rows []models.DiagramSet
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// listPublicDocuments 返回所有已发布的文档（published_revision_id IS NOT NULL）。
func (s *Service) listPublicDocuments(query string) ([]models.Document, error) {
	q := s.db.Model(&models.Document{}).
		Where("published_revision_id IS NOT NULL").
		Where("is_archived = ?", false)
	if t := strings.TrimSpace(query); t != "" {
		q = q.Where("LOWER(title) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	var rows []models.Document
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// listPublicCodesets 返回 visibility=public 的代码集项目。
func (s *Service) listPublicCodesets(query string) ([]models.Project, error) {
	q := s.db.Model(&models.Project{}).
		Where("visibility = ?", models.VisibilityPublic)
	if t := strings.TrimSpace(query); t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	var rows []models.Project
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// listPublicSkills 返回 visibility IN (public, system) 且 status=active 的技能。
func (s *Service) listPublicSkills(query string) ([]models.Skill, error) {
	q := s.db.Model(&models.Skill{}).
		Where("visibility IN ?", []string{models.SkillVisibilityPublic, models.SkillVisibilitySystem}).
		Where("status = ?", models.SkillStatusActive)
	if t := strings.TrimSpace(query); t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	var rows []models.Skill
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func normalizeListAssetsFilter(filter ListAssetsFilter) ListAssetsFilter {
	if filter.Type == "" {
		filter.Type = AssetTypeAll
	}
	filter.Query = strings.TrimSpace(filter.Query)
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 {
		filter.PageSize = 30
	}
	if filter.PageSize > 100 {
		filter.PageSize = 100
	}
	return filter
}

func diagramToAsset(row *models.DiagramSet) Asset {
	ownerID := ""
	if row.OwnerID != nil {
		ownerID = row.OwnerID.String()
	}
	return Asset{
		Kind:      AssetTypeDiagram,
		ID:        row.ID.String(),
		Title:     row.Name,
		Engine:    row.Engine,
		OwnerID:   ownerID,
		UpdatedAt: row.UpdatedAt,
		CreatedAt: row.CreatedAt,
	}
}

func documentToAsset(row *models.Document) Asset {
	return Asset{
		Kind:      AssetTypeDoc,
		ID:        row.ID.String(),
		Title:     row.Title,
		OwnerID:   row.CreatedBy.String(),
		UpdatedAt: row.UpdatedAt,
		CreatedAt: row.CreatedAt,
	}
}

func codesetToAsset(row *models.Project) Asset {
	return Asset{
		Kind:      AssetTypeCodeset,
		ID:        row.ID.String(),
		Title:     row.Name,
		OwnerID:   row.OwnerID.String(),
		UpdatedAt: row.UpdatedAt,
		CreatedAt: row.CreatedAt,
	}
}

func skillToAsset(row *models.Skill) Asset {
	ownerID := ""
	if row.OwnerID != nil {
		ownerID = row.OwnerID.String()
	}
	return Asset{
		Kind:      AssetTypeSkill,
		ID:        row.ID.String(),
		Title:     row.Name,
		OwnerID:   ownerID,
		UpdatedAt: row.UpdatedAt,
		CreatedAt: row.CreatedAt,
	}
}

// listPublicDiagramParadigms 返回 visibility IN ('public','system') 且 status='active' 的图范式。
// ADR 0014 §一 Slice 4：图范式进 Market。与 listPublicSkills（system skill 同样上架）
// 及 ForkParadigm（允许 fork public/system）对齐——平台 seed 的 system 图范式作为
// 平台持有的 public 资产可被社区浏览/fork，不应在 Market 静默缺席。
func (s *Service) listPublicDiagramParadigms(query string) ([]models.DiagramTemplate, error) {
	q := s.db.Model(&models.DiagramTemplate{}).
		Where("visibility IN ?", []string{
			models.DiagramTemplateVisibilityPublic,
			models.DiagramTemplateVisibilitySystem,
		}).
		Where("status = ?", models.DiagramTemplateStatusActive)
	if t := strings.TrimSpace(query); t != "" {
		q = q.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(t)+"%")
	}
	var rows []models.DiagramTemplate
	if err := q.Order("updated_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func diagramParadigmToAsset(row *models.DiagramTemplate) Asset {
	ownerID := ""
	if row.OwnerID != nil {
		ownerID = row.OwnerID.String()
	}
	return Asset{
		Kind:      AssetTypeDiagramParadigm,
		ID:        row.ID.String(),
		Title:     row.Name,
		Engine:    row.Engine,
		OwnerID:   ownerID,
		UpdatedAt: row.UpdatedAt,
		CreatedAt: row.CreatedAt,
	}
}
