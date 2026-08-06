package studio

import (
	"errors"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
	"github.com/quboliu/code-scalpel/backend/pkg/api/label"
)

type diagramSetAssetLister struct {
	inner *diagramset.Service
}

// NewDiagramSetAssetLister adapts DiagramSet owner queries for Studio.
func NewDiagramSetAssetLister(inner *diagramset.Service) DiagramAssetLister {
	if inner == nil {
		return nil
	}
	return diagramSetAssetLister{inner: inner}
}

func (l diagramSetAssetLister) ListStudioDiagramAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.DiagramSet, error) {
	return l.inner.ListOwnedForStudio(userID, diagramset.StudioListFilter{
		Query:  filter.Query,
		Status: filter.Status,
		IDs:    filter.IDs,
	})
}

type documentAssetLister struct {
	inner *doccollection.Service
}

// NewDocumentAssetLister adapts Document owner queries for Studio.
func NewDocumentAssetLister(inner *doccollection.Service) DocumentAssetLister {
	if inner == nil {
		return nil
	}
	return documentAssetLister{inner: inner}
}

func (l documentAssetLister) ListStudioDocumentAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.Document, error) {
	return l.inner.ListOwnedDocumentsForStudio(userID, doccollection.StudioDocumentListFilter{
		Query:  filter.Query,
		Status: filter.Status,
		IDs:    filter.IDs,
	})
}

type labelAssetIndex struct {
	inner *label.Service
}

// NewLabelAssetIndex adapts Label membership queries for Studio.
func NewLabelAssetIndex(inner *label.Service) AssetLabelIndex {
	if inner == nil {
		return nil
	}
	return labelAssetIndex{inner: inner}
}

func (i labelAssetIndex) AssetIDsForLabel(ownerID, labelID uuid.UUID) ([]uuid.UUID, []uuid.UUID, error) {
	diagramIDs, docIDs, err := i.inner.AssetIDsForLabel(ownerID, labelID)
	if err != nil {
		return nil, nil, studioLabelErrorFromLabel(err)
	}
	return diagramIDs, docIDs, nil
}

func (i labelAssetIndex) LabelsForDiagramAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	return i.inner.LabelsForAssets(ownerID, label.AssetTypeDiagram, assetIDs)
}

func (i labelAssetIndex) LabelsForDocumentAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	return i.inner.LabelsForAssets(ownerID, label.AssetTypeDoc, assetIDs)
}

func studioLabelErrorFromLabel(err error) error {
	if errors.Is(err, label.ErrLabelNotFound) {
		return ErrStudioLabelNotFound
	}
	return err
}
