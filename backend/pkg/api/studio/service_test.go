package studio

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeDiagramAssetLister struct {
	rows       []models.DiagramSet
	lastFilter AssetProviderFilter
}

func (f *fakeDiagramAssetLister) ListStudioDiagramAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.DiagramSet, error) {
	f.lastFilter = filter
	return f.rows, nil
}

type fakeDocumentAssetLister struct {
	rows       []models.Document
	lastFilter AssetProviderFilter
}

func (f *fakeDocumentAssetLister) ListStudioDocumentAssets(userID uuid.UUID, filter AssetProviderFilter) ([]models.Document, error) {
	f.lastFilter = filter
	return f.rows, nil
}

type fakeAssetLabelIndex struct {
	labelDiagramIDs []uuid.UUID
	labelDocIDs     []uuid.UUID
	diagramLabels   map[uuid.UUID][]uuid.UUID
	docLabels       map[uuid.UUID][]uuid.UUID
	err             error
}

func (f fakeAssetLabelIndex) AssetIDsForLabel(ownerID, labelID uuid.UUID) ([]uuid.UUID, []uuid.UUID, error) {
	if f.err != nil {
		return nil, nil, f.err
	}
	return f.labelDiagramIDs, f.labelDocIDs, nil
}

func (f fakeAssetLabelIndex) LabelsForDiagramAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	return f.diagramLabels, nil
}

func (f fakeAssetLabelIndex) LabelsForDocumentAssets(ownerID uuid.UUID, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	return f.docLabels, nil
}

func TestListAssetsUsesStudioProviderInterfaces(t *testing.T) {
	userID := uuid.New()
	labelID := uuid.New()
	diagramID := uuid.New()
	docID := uuid.New()
	diagramLabelID := uuid.New()
	docLabelID := uuid.New()
	now := time.Date(2026, 6, 24, 16, 57, 0, 0, time.UTC)
	publishedDiagramVersionID := uuid.New()
	publishedDocRevision := uuid.New()
	diagrams := &fakeDiagramAssetLister{
		rows: []models.DiagramSet{
			{
				ID:                    diagramID,
				Name:                  "Architecture Map",
				Engine:                "mermaid",
				PublishedVersionID:    &publishedDiagramVersionID,
				HasUnpublishedChanges: true,
				UpdatedAt:             now.Add(-time.Minute),
				CreatedAt:             now.Add(-time.Hour),
			},
		},
	}
	documents := &fakeDocumentAssetLister{
		rows: []models.Document{
			{
				ID:                    docID,
				Title:                 "Roadmap",
				PublishedRevisionID:   &publishedDocRevision,
				HasUnpublishedChanges: false,
				UpdatedAt:             now,
				CreatedAt:             now.Add(-2 * time.Hour),
			},
		},
	}
	labels := fakeAssetLabelIndex{
		labelDiagramIDs: []uuid.UUID{diagramID},
		labelDocIDs:     []uuid.UUID{docID},
		diagramLabels:   map[uuid.UUID][]uuid.UUID{diagramID: {diagramLabelID}},
		docLabels:       map[uuid.UUID][]uuid.UUID{docID: {docLabelID}},
	}

	got, err := NewService(diagrams, documents, labels).ListAssets(userID, ListAssetsFilter{
		Type:     AssetTypeAll,
		Status:   AssetStatusPublished,
		Query:    " roadmap ",
		LabelID:  labelID,
		Page:     1,
		PageSize: 10,
	})
	if err != nil {
		t.Fatalf("ListAssets: %v", err)
	}

	if diagrams.lastFilter.Query != "roadmap" || diagrams.lastFilter.Status != string(AssetStatusPublished) {
		t.Fatalf("diagram filter = %#v, want trimmed query and published status", diagrams.lastFilter)
	}
	if len(diagrams.lastFilter.IDs) != 1 || diagrams.lastFilter.IDs[0] != diagramID {
		t.Fatalf("diagram ids = %#v, want %s", diagrams.lastFilter.IDs, diagramID)
	}
	if documents.lastFilter.Query != "roadmap" || documents.lastFilter.Status != string(AssetStatusPublished) {
		t.Fatalf("document filter = %#v, want trimmed query and published status", documents.lastFilter)
	}
	if len(documents.lastFilter.IDs) != 1 || documents.lastFilter.IDs[0] != docID {
		t.Fatalf("document ids = %#v, want %s", documents.lastFilter.IDs, docID)
	}
	if got.Total != 2 || len(got.Items) != 2 {
		t.Fatalf("result total/len = %d/%d, want 2/2", got.Total, len(got.Items))
	}
	if got.Items[0].Kind != AssetTypeDoc || got.Items[0].ID != docID.String() {
		t.Fatalf("first item = %#v, want newest document", got.Items[0])
	}
	if len(got.Items[0].LabelIDs) != 1 || got.Items[0].LabelIDs[0] != docLabelID.String() {
		t.Fatalf("doc label ids = %#v, want %s", got.Items[0].LabelIDs, docLabelID)
	}
	if got.Items[1].Kind != AssetTypeDiagram || got.Items[1].Engine != "mermaid" {
		t.Fatalf("second item = %#v, want diagram with engine", got.Items[1])
	}
	if len(got.Items[1].LabelIDs) != 1 || got.Items[1].LabelIDs[0] != diagramLabelID.String() {
		t.Fatalf("diagram label ids = %#v, want %s", got.Items[1].LabelIDs, diagramLabelID)
	}
}

func TestListAssetsReturnsEmptyForUnknownStudioLabel(t *testing.T) {
	userID := uuid.New()
	result, err := NewService(
		&fakeDiagramAssetLister{},
		&fakeDocumentAssetLister{},
		fakeAssetLabelIndex{err: ErrStudioLabelNotFound},
	).ListAssets(userID, ListAssetsFilter{LabelID: uuid.New()})
	if err != nil {
		t.Fatalf("ListAssets: %v", err)
	}
	if result.Total != 0 || len(result.Items) != 0 {
		t.Fatalf("result = %#v, want empty result", result)
	}
}

func TestListAssetsPropagatesLabelIndexErrors(t *testing.T) {
	wantErr := errors.New("label index unavailable")
	_, err := NewService(
		&fakeDiagramAssetLister{},
		&fakeDocumentAssetLister{},
		fakeAssetLabelIndex{err: wantErr},
	).ListAssets(uuid.New(), ListAssetsFilter{LabelID: uuid.New()})
	if !errors.Is(err, wantErr) {
		t.Fatalf("err = %v, want %v", err, wantErr)
	}
}
