package studio

import (
	"errors"
	"sort"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var ErrStudioLabelNotFound = errors.New("studio label not found")

// AssetProviderFilter holds the provider filters needed by Studio aggregation.
type AssetProviderFilter struct {
	Query  string
	Status string
	IDs    []uuid.UUID
}

// DiagramAssetLister lists owner-scoped diagram assets for Studio aggregation.
type DiagramAssetLister interface {
	ListStudioDiagramAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.DiagramSet, error)
}

// DocumentAssetLister lists owner-scoped document assets for Studio aggregation.
type DocumentAssetLister interface {
	ListStudioDocumentAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.Document, error)
}

// AssetLabelIndex resolves owner-scoped Studio label membership.
type AssetLabelIndex interface {
	AssetIDsForLabel(ownerID, labelID uuid.UUID) (diagramIDs, docIDs []uuid.UUID, err error)
	LabelsForDiagramAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error)
	LabelsForDocumentAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error)
}

// Service aggregates type-specific creative assets into Studio's owner view.
type Service struct {
	diagrams  DiagramAssetLister
	documents DocumentAssetLister
	labels    AssetLabelIndex
}

// NewService creates a Studio aggregation service.
func NewService(diagrams DiagramAssetLister, documents DocumentAssetLister, labels AssetLabelIndex) *Service {
	return &Service{diagrams: diagrams, documents: documents, labels: labels}
}

// ListAssets returns the caller's Studio assets.
func (s *Service) ListAssets(userID uuid.UUID, filter ListAssetsFilter) (ListAssetsResult, error) {
	filter = normalizeListAssetsFilter(filter)

	assets := make([]Asset, 0)
	status := string(filter.Status)
	if filter.Status == AssetStatusAll {
		status = ""
	}

	// Label filter: resolve the (owner, label) membership into per-type id sets.
	// nil = no filter; a non-nil (possibly empty) slice restricts that type.
	var diagramIDs, docIDs []uuid.UUID
	labelActive := filter.LabelID != uuid.Nil
	if labelActive {
		dIDs, docIDsResolved, err := s.labels.AssetIDsForLabel(userID, filter.LabelID)
		if err != nil {
			// Unknown / non-owned label → empty result, no leak.
			if errors.Is(err, ErrStudioLabelNotFound) {
				return ListAssetsResult{Items: []Asset{}, Total: 0, Page: filter.Page, PageSize: filter.PageSize}, nil
			}
			return ListAssetsResult{}, err
		}
		// Force non-nil so the downstream filter restricts (empty → empty result).
		diagramIDs = nonNilIDs(dIDs)
		docIDs = nonNilIDs(docIDsResolved)
	}

	// MVP 取舍：本片先分别走 DiagramSet / Document 的 owner-scoped 查询，
	// 在内存中跨类型合并、按 updated_at 统一排序并分页。大数据量下可后续
	// 升级为 Studio catalog 读模型，避免每次扫描两侧 owner 全量资产。
	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDiagram {
		rows, err := s.diagrams.ListStudioDiagramAssets(userID, AssetProviderFilter{
			Query:  filter.Query,
			Status: status,
			IDs:    diagramIDs,
		})
		if err != nil {
			return ListAssetsResult{}, err
		}
		for i := range rows {
			assets = append(assets, diagramToAsset(&rows[i]))
		}
	}

	if filter.Type == AssetTypeAll || filter.Type == AssetTypeDoc {
		rows, err := s.documents.ListStudioDocumentAssets(userID, AssetProviderFilter{
			Query:  filter.Query,
			Status: status,
			IDs:    docIDs,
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

	// Decorate the page's assets with the labels they carry (owner-scoped), so
	// cards can show / toggle membership. Only the paged ids are queried.
	if err := s.decorateLabels(userID, assets); err != nil {
		return ListAssetsResult{}, err
	}

	return ListAssetsResult{
		Items:    assets,
		Total:    total,
		Page:     filter.Page,
		PageSize: filter.PageSize,
	}, nil
}

// decorateLabels fills Asset.LabelIDs for the given page of assets.
func (s *Service) decorateLabels(userID uuid.UUID, assets []Asset) error {
	if len(assets) == 0 {
		return nil
	}
	var diagramIDs, docIDs []uuid.UUID
	for i := range assets {
		id, err := uuid.Parse(assets[i].ID)
		if err != nil {
			continue
		}
		switch assets[i].Kind {
		case AssetTypeDiagram:
			diagramIDs = append(diagramIDs, id)
		case AssetTypeDoc:
			docIDs = append(docIDs, id)
		}
	}
	diagMap, err := s.labels.LabelsForDiagramAssets(userID, diagramIDs)
	if err != nil {
		return err
	}
	docMap, err := s.labels.LabelsForDocumentAssets(userID, docIDs)
	if err != nil {
		return err
	}
	for i := range assets {
		id, err := uuid.Parse(assets[i].ID)
		if err != nil {
			continue
		}
		var ids []uuid.UUID
		switch assets[i].Kind {
		case AssetTypeDiagram:
			ids = diagMap[id]
		case AssetTypeDoc:
			ids = docMap[id]
		}
		labelIDs := make([]string, 0, len(ids))
		for _, lid := range ids {
			labelIDs = append(labelIDs, lid.String())
		}
		assets[i].LabelIDs = labelIDs
	}
	return nil
}

// nonNilIDs returns a non-nil slice (so callers can distinguish "no filter"
// from "filter with zero candidates").
func nonNilIDs(ids []uuid.UUID) []uuid.UUID {
	if ids == nil {
		return []uuid.UUID{}
	}
	return ids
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
	if row.PublishedVersionID != nil {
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
