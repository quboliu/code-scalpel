package doccollection

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type docCollectionParadigmExtractionCall struct {
	assetKind models.ParadigmAssetKind
	assetID   uuid.UUID
}

func TestDocumentCreationEnqueuesOnlyAtUnicodeThresholdBestEffort(t *testing.T) {
	db := newDocCollectionTestDB(t)
	ownerID := uuid.New()
	collectionID := uuid.New()
	enqueuer := &fakeDocCollectionParadigmExtractionEnqueuer{err: errors.New("queue unavailable")}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)
	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")

	if _, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:    "199 字文档",
		Markdown: strings.Repeat("文", 199),
	}); err != nil {
		t.Fatalf("CreateDocument 199 runes: %v", err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("199-rune create enqueue calls = %d, want 0", len(enqueuer.calls))
	}

	created, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:    "200 字文档",
		Markdown: strings.Repeat("文", 200),
	})
	if err != nil {
		t.Fatalf("CreateDocument 200 runes with enqueue failure: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)
}

func TestDocumentBodySavesRetryEligibleEnqueue(t *testing.T) {
	db := newDocCollectionTestDB(t)
	ownerID := uuid.New()
	collectionID := uuid.New()
	enqueuer := &fakeDocCollectionParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)
	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")

	created, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:    "草稿",
		Markdown: strings.Repeat("文", 199),
	})
	if err != nil {
		t.Fatal(err)
	}

	eligibleMarkdown := strings.Repeat("文", 200)
	if _, err := svc.UpdateDocument(created.ID, ownerID, UpdateDocumentRequest{Markdown: &eligibleMarkdown}); err != nil {
		t.Fatalf("first eligible body save: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	if _, err := svc.UpdateDocument(created.ID, ownerID, UpdateDocumentRequest{Markdown: &eligibleMarkdown}); err != nil {
		t.Fatalf("repeated eligible body save: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 1, created.ID)

	metadataOnly := "只改标题"
	if _, err := svc.UpdateDocument(created.ID, ownerID, UpdateDocumentRequest{Title: &metadataOnly}); err != nil {
		t.Fatalf("metadata-only save: %v", err)
	}
	if len(enqueuer.calls) != 2 {
		t.Fatalf("metadata-only enqueue calls = %d, want 2 total", len(enqueuer.calls))
	}
}

func TestDocumentThresholdFallsBackToContentWhenMarkdownIsEmpty(t *testing.T) {
	db := newDocCollectionTestDB(t)
	ownerID := uuid.New()
	collectionID := uuid.New()
	enqueuer := &fakeDocCollectionParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)
	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")

	content199, err := json.Marshal(strings.Repeat("文", 197))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:   "content 199",
		Content: content199,
	}); err != nil {
		t.Fatal(err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("199-rune fallback content enqueue calls = %d, want 0", len(enqueuer.calls))
	}

	content200, err := json.Marshal(strings.Repeat("文", 198))
	if err != nil {
		t.Fatal(err)
	}
	created, err := svc.CreateDocument(collectionID, ownerID, CreateDocumentRequest{
		Title:   "content 200",
		Content: content200,
	})
	if err != nil {
		t.Fatal(err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)
}

func TestSpaceRefreshEnqueuesWhenPersistedMarkdownReachesThreshold(t *testing.T) {
	db := newDocCollectionTestDB(t)
	ownerID := uuid.New()
	spaceItemID := uuid.New()
	enqueuer := &fakeDocCollectionParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	created, err := svc.CreateFromSpaceFile(
		ownerID, spaceItemID, "space.md", strings.Repeat("文", 199), time.Now().UTC(),
	)
	if err != nil {
		t.Fatal(err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("short space create enqueue calls = %d, want 0", len(enqueuer.calls))
	}

	if _, err := svc.CreateFromSpaceFile(
		ownerID, spaceItemID, "space.md", strings.Repeat("文", 200), created.UpdatedAt.Add(time.Minute),
	); err != nil {
		t.Fatalf("eligible space refresh: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)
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
		Markdown: strings.Repeat("新", 200),
	})
	if err != nil {
		t.Fatalf("CreateDocument with enqueue failure: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	enqueuer.err = nil
	spaceItemID := uuid.New()
	spaceMarkdown := strings.Repeat("空", 200)
	fromSpace, err := svc.CreateFromSpaceFile(ownerID, spaceItemID, "space.md", spaceMarkdown, time.Now().UTC())
	if err != nil {
		t.Fatalf("CreateFromSpaceFile: %v", err)
	}
	assertDocCollectionParadigmExtractionCall(t, enqueuer.calls, 1, fromSpace.ID)
	if _, err := svc.CreateFromSpaceFile(ownerID, spaceItemID, "space.md", spaceMarkdown, time.Now().UTC()); err != nil {
		t.Fatalf("CreateFromSpaceFile existing: %v", err)
	}
	if len(enqueuer.calls) != 2 {
		t.Fatalf("existing space document enqueue calls = %d, want 2 total", len(enqueuer.calls))
	}

	sourceID := uuid.New()
	insertDocCollectionTestDocumentWithMarkdown(t, db, sourceID, collectionID, ownerID, strings.Repeat("公", 200))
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
