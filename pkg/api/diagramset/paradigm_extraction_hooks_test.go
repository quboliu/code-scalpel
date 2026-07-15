package diagramset

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type diagramParadigmExtractionCall struct {
	assetKind models.ParadigmAssetKind
	assetID   uuid.UUID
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
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create with enqueue failure: %v", err)
	}
	assertDiagramParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	enqueuer.err = nil
	aiGenerated, err := svc.CreateAIGenerated(CreateDiagramSetRequest{
		Name:   "AI 流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nX-->Y",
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
