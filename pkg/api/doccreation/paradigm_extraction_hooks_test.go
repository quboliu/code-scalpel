package doccreation

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type docCreationParadigmExtractionCall struct {
	assetKind models.ParadigmAssetKind
	assetID   uuid.UUID
}

type fakeDocCreationParadigmExtractionEnqueuer struct {
	calls []docCreationParadigmExtractionCall
	err   error
}

func (f *fakeDocCreationParadigmExtractionEnqueuer) Enqueue(_ context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	f.calls = append(f.calls, docCreationParadigmExtractionCall{assetKind: assetKind, assetID: assetID})
	return f.err
}

func TestDocCreationPathsEnqueueParadigmExtractionAfterCommit(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{err: errors.New("queue unavailable")}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	created, revision, err := svc.CreateDocument(userID, CreateDocumentRequest{
		Title:    "初始文档",
		Markdown: "# 初始文档",
	})
	if err != nil {
		t.Fatalf("CreateDocument with enqueue failure: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 0, created.ID)

	enqueuer.err = nil
	forked, _, err := svc.ForkDraftFromRevision(userID, created.ID, revision.ID, "历史副本")
	if err != nil {
		t.Fatalf("ForkDraftFromRevision: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 1, forked.ID)

	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		Status:           models.DocCreationPlanStatusConfirmed,
		Goal:             "生成一份新文档",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}
	_, generatedDoc, _, _, err := svc.GeneratePlan(context.Background(), userID, plan.ID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 2, generatedDoc.ID)
}

func assertDocCreationParadigmExtractionCall(t *testing.T, calls []docCreationParadigmExtractionCall, index int, wantID uuid.UUID) {
	t.Helper()
	if len(calls) != index+1 {
		t.Fatalf("enqueue calls = %d, want %d", len(calls), index+1)
	}
	if calls[index].assetKind != models.ParadigmAssetKindDocument || calls[index].assetID != wantID {
		t.Fatalf("enqueue call[%d] = %+v, want document/%s", index, calls[index], wantID)
	}
}
