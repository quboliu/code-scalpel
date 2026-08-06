package diagramset

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type diagramParadigmExtractionCall struct {
	assetKind models.ParadigmAssetKind
	assetID   uuid.UUID
}

func TestDiagramCreationEnqueuesOnlyAtUnicodeThresholdBestEffort(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	enqueuer := &fakeDiagramParadigmExtractionEnqueuer{err: errors.New("queue unavailable")}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	if _, err := svc.Create(CreateDiagramSetRequest{
		Name:   "199 字图",
		Engine: "mermaid",
		Source: strings.Repeat("图", 199),
	}, ownerID); err != nil {
		t.Fatalf("Create 199 runes: %v", err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("199-rune create enqueue calls = %d, want 0", len(enqueuer.calls))
	}

	created, err := svc.Create(CreateDiagramSetRequest{
		Name:   "200 字图",
		Engine: "mermaid",
		Source: strings.Repeat("图", 200),
	}, ownerID)
	if err != nil {
		t.Fatalf("Create 200 runes with enqueue failure: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)
}

func TestDiagramSourceSavesRetryEligibleEnqueue(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	enqueuer := &fakeDiagramParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	created, err := svc.Create(CreateDiagramSetRequest{
		Name:   "草稿图",
		Engine: "mermaid",
		Source: strings.Repeat("图", 199),
	}, ownerID)
	if err != nil {
		t.Fatal(err)
	}

	eligibleSource := strings.Repeat("图", 200)
	if _, err := svc.Update(ownerID, created.ID, UpdateDiagramSetRequest{Source: &eligibleSource}); err != nil {
		t.Fatalf("first eligible source save: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	if _, err := svc.Update(ownerID, created.ID, UpdateDiagramSetRequest{Source: &eligibleSource}); err != nil {
		t.Fatalf("repeated eligible source save: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 1, created.ID)

	metadataOnly := "只改名称"
	if _, err := svc.Update(ownerID, created.ID, UpdateDiagramSetRequest{Name: &metadataOnly}); err != nil {
		t.Fatalf("metadata-only save: %v", err)
	}
	if len(enqueuer.calls) != 2 {
		t.Fatalf("metadata-only enqueue calls = %d, want 2 total", len(enqueuer.calls))
	}
}

func TestDiagramVersionSaveEnqueuesAfterSourceReachesThreshold(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	enqueuer := &fakeDiagramParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	created, err := svc.Create(CreateDiagramSetRequest{
		Name:   "版本图",
		Engine: "mermaid",
		Source: strings.Repeat("图", 199),
	}, ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.CreateVersion(ownerID, created.ID, CreateDiagramSetVersionRequest{
		Title:        "v1",
		TemplateBody: strings.Repeat("图", 200),
	}); err != nil {
		t.Fatalf("CreateVersion: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)
}

type fakeDiagramParadigmExtractionEnqueuer struct {
	calls []diagramParadigmExtractionCall
	err   error
}

func (f *fakeDiagramParadigmExtractionEnqueuer) Enqueue(_ context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	f.calls = append(f.calls, diagramParadigmExtractionCall{assetKind: assetKind, assetID: assetID})
	return f.err
}

func TestDiagramCreationPathsEnqueueParadigmExtractionBestEffort(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	forkUserID := uuid.New()
	enqueuer := &fakeDiagramParadigmExtractionEnqueuer{err: errors.New("queue unavailable")}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	created, err := svc.Create(CreateDiagramSetRequest{
		Name:   "用户流程图",
		Engine: "mermaid",
		Source: strings.Repeat("用", 200),
	}, ownerID)
	if err != nil {
		t.Fatalf("Create with enqueue failure: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	enqueuer.err = nil
	aiGenerated, err := svc.CreateAIGenerated(CreateDiagramSetRequest{
		Name:   "AI 流程图",
		Engine: "mermaid",
		Source: strings.Repeat("智", 200),
	}, ownerID)
	if err != nil {
		t.Fatalf("CreateAIGenerated: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 1, aiGenerated.ID)

	if _, err := svc.Publish(ownerID, created.ID, created.LatestVersionNo); err != nil {
		t.Fatalf("Publish: %v", err)
	}
	forked, err := svc.Fork(forkUserID, created.ID)
	if err != nil {
		t.Fatalf("Fork: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 2, forked.ID)
}

func assertDiagramParadigmExtractionCall(t *testing.T, calls []diagramParadigmExtractionCall, index int, wantID uuid.UUID) {
	t.Helper()
	if len(calls) != index+1 {
		t.Fatalf("enqueue calls = %d, want %d", len(calls), index+1)
	}
	if calls[index].assetKind != models.ParadigmAssetKindDiagram || calls[index].assetID != wantID {
		t.Fatalf("enqueue call[%d] = %+v, want diagram/%s", index, calls[index], wantID)
	}
}
