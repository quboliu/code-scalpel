package doccreation

import (
	"context"
	"errors"
	"strings"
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
		Markdown: strings.Repeat("文", 200),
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
		Goal:             strings.Repeat("目", 220),
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeAuto,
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

func TestDocCreationSaveHooksRespectThresholdAndBodySaves(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	doc, initialRevision, err := svc.CreateDocument(userID, CreateDocumentRequest{
		Title:    "门槛测试",
		Markdown: strings.Repeat("短", 199),
	})
	if err != nil {
		t.Fatalf("CreateDocument 199: %v", err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("199-rune create calls = %+v, want none", enqueuer.calls)
	}

	newTitle := "只改标题"
	if _, _, err := svc.UpdateDocument(userID, doc.ID, UpdateDocumentRequest{Title: &newTitle}); err != nil {
		t.Fatalf("metadata-only update: %v", err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("metadata-only update calls = %+v, want none", enqueuer.calls)
	}

	body200 := strings.Repeat("达", 200)
	_, revision200, err := svc.UpdateDocument(userID, doc.ID, UpdateDocumentRequest{Markdown: &body200})
	if err != nil {
		t.Fatalf("UpdateDocument 200: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 0, doc.ID)

	if _, _, err := svc.UpdateDocument(userID, doc.ID, UpdateDocumentRequest{Markdown: &body200}); err != nil {
		t.Fatalf("repeat eligible save: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 1, doc.ID)

	if _, _, err := svc.RestoreDraftToRevision(userID, doc.ID, initialRevision.ID); err != nil {
		t.Fatalf("restore 199: %v", err)
	}
	if len(enqueuer.calls) != 2 {
		t.Fatalf("restore 199 calls = %+v, want unchanged", enqueuer.calls)
	}
	if _, _, err := svc.RestoreDraftToRevision(userID, doc.ID, revision200.ID); err != nil {
		t.Fatalf("restore 200: %v", err)
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 2, doc.ID)
}

func TestDocCreationApplyProposalSaveHookUsesCommittedBody(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(
		t,
		db,
		strings.Repeat("旧", 199),
		"{}",
		strings.Repeat("新", 200),
	)
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	_, _, doc, err := svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}
	if doc.Markdown != strings.Repeat("新", 200) {
		t.Fatalf("committed markdown length = %d, want 200", len([]rune(doc.Markdown)))
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 0, fixture.DocumentID)
}

func TestDocCreationAppliedDLPRedactionTriggersExtraction(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(
		t,
		db,
		strings.Repeat("文", 200)+" user@example.com",
		"{}",
		"未使用",
	)
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	_, _, _, revision, err := svc.RedactDraftDLP(
		context.Background(),
		fixture.UserID,
		fixture.DocumentID,
		DLPRedactDraftRequest{Apply: true},
	)
	if err != nil {
		t.Fatalf("RedactDraftDLP: %v", err)
	}
	if revision == nil {
		t.Fatal("applied DLP redaction returned nil revision")
	}
	assertDocCreationParadigmExtractionCall(t, enqueuer.calls, 0, fixture.DocumentID)
}

func TestDocCreationConfirmPlanDoesNotTriggerExistingDocumentExtraction(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))
	doc, _, err := svc.CreateDocument(userID, CreateDocumentRequest{
		Title:    "既有文档",
		Markdown: strings.Repeat("文", 200),
	})
	if err != nil {
		t.Fatalf("CreateDocument: %v", err)
	}
	targetID := doc.ID
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		TargetDocumentID: &targetID,
		Status:           models.DocCreationPlanStatusConfirmed,
		Goal:             "只创建待确认 proposal",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "replace_document",
		PlanJSON:         "{}",
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{}
	svc.WithParadigmExtractionEnqueuer(enqueuer)
	if _, _, _, _, err := svc.GeneratePlan(context.Background(), userID, plan.ID); err != nil {
		t.Fatalf("GeneratePlan confirm: %v", err)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("confirm-only generation calls = %+v, want none", enqueuer.calls)
	}
}

func TestDocCreationDLPPreviewDoesNotTriggerExtraction(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(
		t,
		db,
		strings.Repeat("文", 200)+" user@example.com",
		"{}",
		"未使用",
	)
	enqueuer := &fakeDocCreationParadigmExtractionEnqueuer{}
	svc := NewService(NewGormRepository(db)).WithParadigmExtractionEnqueuer(enqueuer)

	_, _, _, revision, err := svc.RedactDraftDLP(
		context.Background(),
		fixture.UserID,
		fixture.DocumentID,
		DLPRedactDraftRequest{Apply: false},
	)
	if err != nil {
		t.Fatalf("RedactDraftDLP preview: %v", err)
	}
	if revision != nil {
		t.Fatalf("preview redaction revision = %+v, want nil", revision)
	}
	if len(enqueuer.calls) != 0 {
		t.Fatalf("preview redaction calls = %+v, want none", enqueuer.calls)
	}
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
