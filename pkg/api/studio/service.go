package studio

import (
	"sort"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
)

// Service aggregates type-specific creative assets into Studio's owner view.
type Service struct {
	diagrams  *diagramset.Service
	documents *doccollection.Service
}

// NewService creates a Studio aggregation service.
func NewService(diagrams *diagramset.Service, documents *doccollection.Service) *Service {
	return &Service{diagrams: diagrams, documents: documents}
}

// ListAssets returns the caller's Studio assets.
func (s *Service) ListAssets(userID uuid.UUID, filter ListAssetsFilter) (ListAssetsResult, error) {
	filter = normalizeListAssetsFilter(filter)

	assets := make([]Asset, 0)
	status := string(filter.Status)
	if filter.Status == AssetStatusAll {
		status = ""
	}

	// MVP 取舍：本片先分别走 DiagramSet / Document 的 owner-scoped 查询，
	// 在内存中跨类型合并、按 updated_at 统一排序并分页。大数据量下可后续
	// 升级为 Studio catalog 读模型，避免每次扫描两侧 owner 全量资产。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagram {
		rows, err := s.diagrams.ListOwnedForStudio(userID, diagramset.StudioListFilter{
			Query:  filter.Query,
			Status: status,
		})
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, diagramToAsset(&rows[i]))
		}
	}

	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDoc {
		rows, err := s.documents.ListOwnedDocumentsForStudio(userID, doccollection.StudioDocumentListFilter{
			Query:  filter.Query,
			Status: status,
		})
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, documentToAsset(&rows[i]))
		}
	}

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

func normalizeListAssetsFilter(filter ListAssetsFilter) ListAssetsFilter {
	if filter.Type == "" {
		filter.Type = AssetTypeAll
	}
	if filter.Status == "" {
		filter.Status = AssetStatusAll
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
	status := AssetStatusDraft
	if row.PublishedVersionNo != nil {
		status = AssetStatusPublished
	}
	return Asset{
		Kind:                  AssetTypeDiagram,
		ID:                    row.ID.String(),
		Title:                 row.Name,
		Engine:                row.Engine,
		Status:                status,
		HasUnpublishedChanges: row.HasUnpublishedChanges,
		UpdatedAt:             row.UpdatedAt,
		CreatedAt:             row.CreatedAt,
	}
}

func documentToAsset(row *models.Document) Asset {
	status := AssetStatusDraft
	if row.PublishedRevisionID != nil {
		status = AssetStatusPublished
	}
	return Asset{
		Kind:                  AssetTypeDoc,
		ID:                    row.ID.String(),
		Title:                 row.Title,
		Status:                status,
		HasUnpublishedChanges: row.HasUnpublishedChanges,
		UpdatedAt:             row.UpdatedAt,
		CreatedAt:             row.CreatedAt,
	}
}
