package market

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// Service aggregates public assets from all users into the Market community view.
//
// MVP 取舍：跨类型内存合并 + 分页。每次查询走各类型 public 谓词，在内存中合并排序
// 后再切页。大数据量下可后续升级为 Market 专属读模型（物化视图 / 搜索索引）。
type Service struct {
	repo          Repository
	assetRegistry *assets.Registry
	listers       []assetLister
}

// NewService creates a Market aggregation service.
func NewService(repo Repository) *Service {
	return NewServiceWithAssetRegistry(repo, assets.NewDefaultRegistry())
}

// NewServiceWithAssetRegistry creates a Market service with an explicit asset descriptor registry.
func NewServiceWithAssetRegistry(repo Repository, registry *assets.Registry) *Service {
	if registry == nil {
		registry = assets.NewDefaultRegistry()
	}
	return &Service{
		repo:          repo,
		assetRegistry: registry,
		listers:       defaultAssetListers(),
	}
}

// ListAssets returns community public assets across all users.
func (s *Service) ListAssets(filter ListAssetsFilter) (ListAssetsResult, error) {
	ctx := context.Background()
	filter = normalizeListAssetsFilter(filter)

	assets := make([]Asset, 0)

	for _, lister := range s.listers {
		if filter.Type != AssetTypeAll && filter.Type != lister.kind {
			continue
		}
		rows, err := lister.list(ctx, s.repo, filter)
		if err != nil {
			return ListAssetsResult{}, err
		}
		assets = append(assets, rows...)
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

// Market 展示所有 visibility=public 图集：平台 seed 的 builtin 示例库 + 用户已发布图集。
// ADR 0019 S3：source_kind 仅为来源标记，不参与可见性判定。
func listPublicDiagramAssets(ctx context.Context, repo Repository, filter ListAssetsFilter) ([]Asset, error) {
	rows, err := repo.ListPublicDiagrams(ctx, filter)
	if err != nil {
		return nil, err
	}
	assets := make([]Asset, 0, len(rows))
	for i := range rows {
		assets = append(assets, diagramToAsset(&rows[i]))
	}
	return assets, nil
}

// 使用 documents.published_revision_id IS NOT NULL 谓词。
func listPublicDocumentAssets(ctx context.Context, repo Repository, filter ListAssetsFilter) ([]Asset, error) {
	rows, err := repo.ListPublicDocuments(ctx, filter)
	if err != nil {
		return nil, err
	}
	assets := make([]Asset, 0, len(rows))
	for i := range rows {
		assets = append(assets, documentToAsset(&rows[i]))
	}
	return assets, nil
}

// visibility = public 的 projects（codeset）。
func listPublicCodesetAssets(ctx context.Context, repo Repository, filter ListAssetsFilter) ([]Asset, error) {
	rows, err := repo.ListPublicCodesets(ctx, filter)
	if err != nil {
		return nil, err
	}
	assets := make([]Asset, 0, len(rows))
	for i := range rows {
		assets = append(assets, codesetToAsset(&rows[i]))
	}
	return assets, nil
}

// visibility = public 且 status = active 的 skills。
func listPublicSkillAssets(ctx context.Context, repo Repository, filter ListAssetsFilter) ([]Asset, error) {
	rows, err := repo.ListPublicSkills(ctx, filter)
	if err != nil {
		return nil, err
	}
	assets := make([]Asset, 0, len(rows))
	for i := range rows {
		assets = append(assets, skillToAsset(&rows[i]))
	}
	return assets, nil
}

// visibility = public 且有 published pointer 的 active 图范式。
func listPublicDiagramParadigmAssets(ctx context.Context, repo Repository, filter ListAssetsFilter) ([]Asset, error) {
	rows, err := repo.ListPublicDiagramParadigms(ctx, filter)
	if err != nil {
		return nil, err
	}
	assets := make([]Asset, 0, len(rows))
	for i := range rows {
		assets = append(assets, diagramParadigmToAsset(&rows[i]))
	}
	return assets, nil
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

// ToAssetResponse formats a service-layer asset through the shared descriptor registry.
func (s *Service) ToAssetResponse(item Asset) AssetResponse {
	descriptor := s.assetRegistry.Describe(assets.Kind(item.Kind))
	return AssetResponse{
		Kind:         string(item.Kind),
		ID:           item.ID,
		Title:        item.Title,
		Engine:       item.Engine,
		OwnerID:      item.OwnerID,
		Actions:      descriptor.Actions,
		Capabilities: descriptor.Capabilities,
		Description:  item.Description,
		Summary:      item.Summary,
		Thumbnail:    item.Thumbnail,
		Source:       item.Source,
		SourceKind:   item.SourceKind,
		Tags:         item.Tags,
		Visibility:   item.Visibility,
		Icon:         item.Icon,
		Color:        item.Color,
		Category:     item.Category,
		Namespace:    item.Namespace,
		Language:     item.Language,
		UpdatedAt:    item.UpdatedAt.UTC().Format(time.RFC3339),
		CreatedAt:    item.CreatedAt.UTC().Format(time.RFC3339),
	}
}

type assetLister struct {
	kind AssetType
	list func(context.Context, Repository, ListAssetsFilter) ([]Asset, error)
}

func defaultAssetListers() []assetLister {
	return []assetLister{
		{kind: AssetTypeDiagram, list: listPublicDiagramAssets},
		{kind: AssetTypeDoc, list: listPublicDocumentAssets},
		{kind: AssetTypeCodeset, list: listPublicCodesetAssets},
		{kind: AssetTypeSkill, list: listPublicSkillAssets},
		{kind: AssetTypeDiagramParadigm, list: listPublicDiagramParadigmAssets},
	}
}

func documentToAsset(row *models.Document) Asset {
	return Asset{
		Kind:        AssetTypeDoc,
		ID:          row.ID.String(),
		Title:       row.Title,
		OwnerID:     row.OwnerID.String(),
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
