package doccollection

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type docCollectionParadigmExtractionCall struct {
	assetKind models.ParadigmAssetKind
	assetID   uuid.UUID
}

type fakeDocCollectionParadigmExtractionEnqueuer struct {
	calls []docCollectionParadigmExtractionCall
	err   error
}

func (f *fakeDocCollectionParadigmExtractionEnqueuer) Enqueue(_ context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	f.calls = append(f.calls, docCollectionParadigmExtractionCall{assetKind: assetKind, assetID: assetID})
	return f.err
}

func TestDocumentCreationPathsEnqueueParadigmExtractionBestEffort(t *testing.T) {
	db := newDocCollectionTestDB(t)
	ownerID := uuid.New()
	collectionID := uuid.New()
	enqueuer := &fakeDocCollectionParadigmExtractionEnqueuer{err: errors.New("queue unavailable")}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)
	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")

	created, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:    "新文档",
		Markdown: "# 新文档",
	})
	if err != nil {
		t.Fatalf("CreateDocument with enqueue failure: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	enqueuer.err = nil
	spaceItemID := uuid.New()
	fromSpace, err := svc.CreateFromSpaceFile(ownerID, spaceItemID, "space.md", "# Space", time.Now().UTC())
	if err != nil {
		t.Fatalf("CreateFromSpaceFile: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 1, fromSpace.ID)
	if _, err := svc.CreateFromSpaceFile(ownerID, spaceItemID, "space.md", "# Space", time.Now().UTC()); err != nil {
		t.Fatalf("CreateFromSpaceFile existing: %v", err)
	}
	if len(enqueuer.calls) != 2 {
		t.Fatalf("existing space document enqueue calls = %d, want 2 total", len(enqueuer.calls))
	}

	sourceID := uuid.New()
	insertDocCollectionTestDocumentWithMarkdown(t, db, sourceID, collectionID, ownerID, "# 公开文档")
	if _, err := svc.Publish(ownerID, sourceID, nil); err != nil {
		t.Fatalf("Publish: %v", err)
	}
	forked, err := svc.ForkDocument(uuid.New(), sourceID)
	if err != nil {
		t.Fatalf("ForkDocument: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 2, forked.ID)
}

func assertDocCollectionParadigmExtractionCall(t *testing.T, calls []docCollectionParadigmExtractionCall, index int, wantID uuid.UUID) {
	t.Helper()
	if len(calls) != index+1 {
		t.Fatalf("enqueue calls = %d, want %d", len(calls), index+1)
	}
	if calls[index].assetKind != models.ParadigmAssetKindDocument || calls[index].assetID != wantID {
		t.Fatalf("enqueue call[%d] = %+v, want document/%s", index, calls[index], wantID)
	}
}
