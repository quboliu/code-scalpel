package market

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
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
	// Market 展示所有 visibility=public 图集：平台 seed 的 builtin 示例库 + 用户已发布图集。
	// ADR 0019 S3：source_kind 仅为来源标记，不参与可见性判定。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagram {
		rows, err := s.listPublicDiagrams(filter)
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
		rows, err := s.listPublicDocuments(filter)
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
		rows, err := s.listPublicCodesets(filter)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, codesetToAsset(&rows[i]))
		}
	}

	// ── Skills ────────────────────────────────────────────────────────────────
	// visibility = 'public' AND status = 'active'。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeSkill {
		rows, err := s.listPublicSkills(filter)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, skillToAsset(&rows[i]))
		}
	}

	// ── Diagram Paradigms ─────────────────────────────────────────────────────
	// visibility = 'public'（ADR 0014 §一 Slice 4，词表已收敛为 private/public 二元）。
	// 平台 seed 的图范式作为平台账户持有的 public 资产上架 Market，
	// 与 public 图、public skill 一致。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagramParadigm {
		rows, err := s.listPublicDiagramParadigms(filter)
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, diagramParadigmToAsset(&rows[i]))
		}
	}

	sortAssets(assets, filter.Sort)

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

// listPublicDiagrams 返回所有 visibility=public 图集。
// 使 Market 成为公共图集的统一浏览入口（ADR 0013 R2 / ADR 0019 S3）。
// Preload Tags 以便富预览卡渲染 tag chips；engine / tag facet 过滤在此应用。
func (s *Service) listPublicDiagrams(filter ListAssetsFilter) ([]models.DiagramSet, error) {
	q := s.db.Model(&models.DiagramSet{}).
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

// listPublicDocuments 返回所有已发布的文档（published_revision_id IS NOT NULL）。
// tags 以 jsonb 数组存储，tag facet 过滤用 LIKE 模糊匹配（"%\"tag\"%"）兜底，
// SQLite / PG 同构（不依赖各自的 JSON 函数）。
func (s *Service) listPublicDocuments(filter ListAssetsFilter) ([]models.Document, error) {
	q := s.db.Model(&models.Document{}).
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

// listPublicCodesets 返回 visibility=public 的代码集项目。
// codeset 的「标签」语义即语言；tag facet 在此映射到 language 列过滤。
func (s *Service) listPublicCodesets(filter ListAssetsFilter) ([]models.Project, error) {
	q := s.db.Model(&models.Project{}).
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

// listPublicSkills 返回 visibility = 'public' 且 status=active 的技能。
// skill 的「标签」语义即 category；tag facet 在此映射到 category 列过滤。
func (s *Service) listPublicSkills(filter ListAssetsFilter) ([]models.Skill, error) {
	q := s.db.Model(&models.Skill{}).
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

func normalizeListAssetsFilter(filter ListAssetsFilter) ListAssetsFilter {
	if filter.Type == "" {
		filter.Type = AssetTypeAll
	}
	filter.Query = strings.TrimSpace(filter.Query)
	filter.Engine = strings.TrimSpace(filter.Engine)
	filter.Tag = strings.TrimSpace(filter.Tag)
	switch filter.Sort {
	case AssetSortCreated, AssetSortName:
		// keep
	default:
		filter.Sort = AssetSortUpdated
	}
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

// sortAssets 在内存合并后按所选维度排序，平局用 created_at + id 做稳定打破。
func sortAssets(assets []Asset, mode AssetSort) {
	sort.SliceStable(assets, func(i, j int) bool {
		switch mode {
		case AssetSortName:
			ti, tj := strings.ToLower(assets[i].Title), strings.ToLower(assets[j].Title)
			if ti != tj {
				return ti < tj
			}
		case AssetSortCreated:
			if !assets[i].CreatedAt.Equal(assets[j].CreatedAt) {
				return assets[i].CreatedAt.Before(assets[j].CreatedAt)
			}
		default: // AssetSortUpdated
			if !assets[i].UpdatedAt.Equal(assets[j].UpdatedAt) {
				return assets[i].UpdatedAt.After(assets[j].UpdatedAt)
			}
		}
		if !assets[i].CreatedAt.Equal(assets[j].CreatedAt) {
			return assets[i].CreatedAt.After(assets[j].CreatedAt)
		}
		return assets[i].ID < assets[j].ID
	})
}

// diagramThumbnailURL 返回浏览器可加载的相对缩略图路径，仅在缩略图已就绪时给出。
// 与 diagramset 包的对外契约一致（/diagrams/<id>/thumbnail?v=<ts>）；前端拼 API base。
func diagramThumbnailURL(row *models.DiagramSet) string {
	if row.ThumbnailStatus != models.ThumbnailReady || row.Thumbnail == "" {
		return ""
	}
	return fmt.Sprintf("/diagrams/%s/thumbnail?v=%d", row.ID.String(), row.UpdatedAt.Unix())
}

func diagramUserTags(row *models.DiagramSet) []string {
	tags := make([]string, 0, len(row.Tags))
	for _, t := range row.Tags {
		if t.Namespace == models.DiagramTagUser {
			tags = append(tags, t.Tag)
		}
	}
	return tags
}

func diagramToAsset(row *models.DiagramSet) Asset {
	// ADR 0019 S1：owner 已 NOT NULL（builtin=平台账户持有），直接输出。原先 nil→""
	// 仅是 nullable owner 的产物；现与 codesetToAsset 一致输出真实 owner uuid，前端
	// "是否我的"判定（owner == 当前用户）行为不变。
	ownerID := row.OwnerID.String()
	return Asset{
		Kind:        AssetTypeDiagram,
		ID:          row.ID.String(),
		Title:       row.Name,
		Engine:      row.Engine,
		OwnerID:     ownerID,
		Description: row.Description,
		Summary:     row.Summary,
		Thumbnail:   diagramThumbnailURL(row),
		Source:      row.Source,
		SourceKind:  string(row.SourceKind),
		Tags:        diagramUserTags(row),
		UpdatedAt:   row.UpdatedAt,
		CreatedAt:   row.CreatedAt,
	}
}

func documentToAsset(row *models.Document) Asset {
	return Asset{
		Kind:        AssetTypeDoc,
		ID:          row.ID.String(),
		Title:       row.Title,
		OwnerID:     row.CreatedBy.String(),
		Description: firstLine(row.Markdown),
		Icon:        row.Icon,
		Tags:        parseJSONStringArray(row.Tags),
		UpdatedAt:   row.UpdatedAt,
		CreatedAt:   row.CreatedAt,
	}
}

func codesetToAsset(row *models.Project) Asset {
	return Asset{
		Kind:        AssetTypeCodeset,
		ID:          row.ID.String(),
		Title:       row.Name,
		OwnerID:     row.OwnerID.String(),
		Description: row.Description,
		Visibility:  string(row.Visibility),
		Language:    row.Language,
		UpdatedAt:   row.UpdatedAt,
		CreatedAt:   row.CreatedAt,
	}
}

func skillToAsset(row *models.Skill) Asset {
	ownerID := row.OwnerID.String() // ADR 0019 S1：owner NOT NULL，直接输出（见 diagramToAsset 注释）
	return Asset{
		Kind:        AssetTypeSkill,
		ID:          row.ID.String(),
		Title:       row.Name,
		OwnerID:     ownerID,
		Description: row.Description,
		Visibility:  row.Visibility,
		Icon:        row.Icon,
		Color:       row.Color,
		Category:    row.Category,
		Namespace:   row.Namespace,
		UpdatedAt:   row.UpdatedAt,
		CreatedAt:   row.CreatedAt,
	}
}

// listPublicDiagramParadigms 返回 visibility = 'public' 且 status='active' 的图范式。
// ADR 0014 §一 Slice 4：图范式进 Market。词表已收敛为 private/public 二元，
// 平台 seed 的图范式统一 migrate 为 public，作为平台账户持有的 public 资产可被社区
// 浏览/fork，与 listPublicSkills 及 ForkParadigm（允许 fork public）对齐。
// engine facet 在此应用（图范式 engine-bound 是硬维度）。
func (s *Service) listPublicDiagramParadigms(filter ListAssetsFilter) ([]models.DiagramTemplate, error) {
	q := s.db.Model(&models.DiagramTemplate{}).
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

func diagramParadigmToAsset(row *models.DiagramTemplate) Asset {
	ownerID := row.OwnerID.String() // ADR 0019 S1：owner NOT NULL，直接输出（见 diagramToAsset 注释）
	return Asset{
		Kind:        AssetTypeDiagramParadigm,
		ID:          row.ID.String(),
		Title:       row.Name,
		Engine:      row.Engine,
		OwnerID:     ownerID,
		Description: row.Description,
		Visibility:  row.Visibility,
		UpdatedAt:   row.UpdatedAt,
		CreatedAt:   row.CreatedAt,
	}
}

// firstLine 取 markdown 首个非空行（去掉前导 #），作为列表/卡片摘要。截断到 200 字符。
func firstLine(md string) string {
	for _, line := range strings.Split(md, "\n") {
		s := strings.TrimSpace(strings.TrimLeft(line, "# "))
		if s != "" {
			if len(s) > 200 {
				return s[:200]
			}
			return s
		}
	}
	return ""
}

// parseJSONStringArray 解析形如 ["a","b"] 的 jsonb 文本为字符串切片。
// 容错：非法 JSON 或空返回 nil（不影响主流程）。
func parseJSONStringArray(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "[]" {
		return nil
	}
	var out []string
	if err := json.Unmarshal([]byte(raw), &out); err != nil {
		return nil
	}
	return out
}
