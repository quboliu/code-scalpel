package doccreation

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeDocAgentRunner struct {
	result   *DocAgentResult
	err      error
	requests []DocAgentRequest
}

func (f *fakeDocAgentRunner) RunDocCreation(_ context.Context, req DocAgentRequest) (*DocAgentResult, error) {
	f.requests = append(f.requests, req)
	return f.result, f.err
}

func TestGeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	planID := uuid.New()

	plan := models.DocCreationPlan{
		ID:               planID,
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

	generatedPlan, generatedDoc, currentRevision, proposal, err := svc.GeneratePlan(context.Background(), userID, planID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}
	if generatedPlan.Status != models.DocCreationPlanStatusExecuted {
		t.Fatalf("plan status = %s, want executed", generatedPlan.Status)
	}
	if generatedPlan.TargetDocumentID == nil || *generatedPlan.TargetDocumentID != generatedDoc.ID {
		t.Fatalf("plan target document = %v, want generated doc %s", generatedPlan.TargetDocumentID, generatedDoc.ID)
	}
	if currentRevision == nil {
		t.Fatal("current revision = nil, want initial revision")
	}
	if currentRevision.DocumentID != generatedDoc.ID {
		t.Fatalf("revision document id = %s, want %s", currentRevision.DocumentID, generatedDoc.ID)
	}
	if generatedDoc.CurrentRevisionID == nil || *generatedDoc.CurrentRevisionID != currentRevision.ID {
		t.Fatalf("doc current revision = %v, want %s", generatedDoc.CurrentRevisionID, currentRevision.ID)
	}
	if proposal.DocumentID != generatedDoc.ID {
		t.Fatalf("proposal document id = %s, want %s", proposal.DocumentID, generatedDoc.ID)
	}

	var storedPlan models.DocCreationPlan
	if err := db.First(&storedPlan, "id = ?", planID).Error; err != nil {
		t.Fatalf("load stored plan: %v", err)
	}
	if storedPlan.TargetDocumentID == nil || *storedPlan.TargetDocumentID != generatedDoc.ID {
		t.Fatalf("stored plan target document = %v, want %s", storedPlan.TargetDocumentID, generatedDoc.ID)
	}
	if storedPlan.Status != models.DocCreationPlanStatusExecuted {
		t.Fatalf("stored plan status = %s, want executed", storedPlan.Status)
	}
}

func TestGeneratePlanUsesDocAgentRunnerResult(t *testing.T) {
	db := newDocCreationTestDB(t)
	sessionID := uuid.New()
	runner := &fakeDocAgentRunner{
		result: &DocAgentResult{
			SessionID:       sessionID,
			PreviewMarkdown: "# Agent Preview\n\n由真实 Doc Agent 生成。",
		},
	}
	svc := NewService(db).WithDocAgentRunner(runner)
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()

	collection := models.DocumentCollection{
		ID:      collectionID,
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collectionID,
		OwnerID:           userID,
		Visibility:        models.DocumentVisibilityPrivate,
		Title:             "旧文档",
		Tags:              "[]",
		Content:           "{}",
		Markdown:          "# 旧文档\n\n旧内容",
		Attachments:       "{}",
		CurrentRevisionID: &baseRevisionID,
		CreatedBy:         userID,
	}
	baseRevision := models.DocumentRevision{
		ID:               baseRevisionID,
		DocumentID:       docID,
		MarkdownSnapshot: doc.Markdown,
		ContentSnapshot:  "{}",
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		CreatedBy:        userID,
	}
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		TargetDocumentID: &docID,
		Status:           models.DocCreationPlanStatusConfirmed,
		Goal:             "生成真实 Agent 文档",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "rewrite_document",
		PlanJSON:         "{}",
	}
	for _, record := range []any{&collection, &doc, &baseRevision, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	generatedPlan, generatedDoc, currentRevision, proposal, err := svc.GeneratePlan(context.Background(), userID, planID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}
	if generatedPlan.Status != models.DocCreationPlanStatusExecuted {
		t.Fatalf("plan status = %s, want executed", generatedPlan.Status)
	}
	if generatedDoc.ID != docID {
		t.Fatalf("document id = %s, want %s", generatedDoc.ID, docID)
	}
	if currentRevision == nil || currentRevision.ID != baseRevisionID {
		t.Fatalf("current revision = %v, want base revision %s", currentRevision, baseRevisionID)
	}
	if proposal.SessionID == nil || *proposal.SessionID != sessionID {
		t.Fatalf("proposal session_id = %v, want %s", proposal.SessionID, sessionID)
	}
	if proposal.PreviewMarkdown != runner.result.PreviewMarkdown {
		t.Fatalf("proposal preview = %q, want agent preview", proposal.PreviewMarkdown)
	}
	if len(runner.requests) != 1 {
		t.Fatalf("runner requests = %d, want 1", len(runner.requests))
	}
	if runner.requests[0].OperationType != models.DocumentProposalOpReplaceDocument {
		t.Fatalf("runner operation = %s, want replace_document", runner.requests[0].OperationType)
	}
	if runner.requests[0].CurrentRevision == nil || runner.requests[0].CurrentRevision.ID != baseRevisionID {
		t.Fatalf("runner current revision = %v, want %s", runner.requests[0].CurrentRevision, baseRevisionID)
	}

	var patch struct {
		GeneratedBy    string `json:"generated_by"`
		AgentSessionID string `json:"agent_session_id"`
		AgentSkillSlug string `json:"agent_skill_slug"`
	}
	if err := json.Unmarshal([]byte(proposal.PatchJSON), &patch); err != nil {
		t.Fatalf("proposal patch invalid JSON: %v", err)
	}
	if patch.GeneratedBy != "doc_creation_agent" {
		t.Fatalf("generated_by = %q, want doc_creation_agent", patch.GeneratedBy)
	}
	if patch.AgentSessionID != sessionID.String() {
		t.Fatalf("agent_session_id = %q, want %s", patch.AgentSessionID, sessionID)
	}
	if patch.AgentSkillSlug != docCreationAgentSkillSlug {
		t.Fatalf("agent_skill_slug = %q, want %s", patch.AgentSkillSlug, docCreationAgentSkillSlug)
	}
	var traceEventCount int64
	if err := db.Model(&models.AgentTraceEvent{}).Where("proposal_id = ?", proposal.ID).Count(&traceEventCount).Error; err != nil {
		t.Fatalf("count trace events: %v", err)
	}
	if traceEventCount == 0 {
		t.Fatalf("expected persisted trace events for generated proposal")
	}
}

func TestGeneratePlanStripsDocAgentConversationalPreamble(t *testing.T) {
	db := newDocCreationTestDB(t)
	runner := &fakeDocAgentRunner{
		result: &DocAgentResult{
			SessionID: uuid.New(),
			PreviewMarkdown: strings.Join([]string{
				"好的，遵照您的指示。作为 Code Scalpel 智能分析引擎的报告生成器，我将根据您提供的分析目标“继续润色一下这篇文档”以及相关的分析数据，生成一份结构清晰、数据驱动且包含可操作建议的 Markdown 分析报告。",
				"",
				"---",
				"",
				"# 文档润色分析报告",
				"",
				"## 核心发现",
				"",
				"这是最终报告正文。",
			}, "\n"),
		},
	}
	svc := NewService(db).WithDocAgentRunner(runner)
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()

	collection := models.DocumentCollection{
		ID:      collectionID,
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collectionID,
		OwnerID:           userID,
		Visibility:        models.DocumentVisibilityPrivate,
		Title:             "待润色文档",
		Tags:              "[]",
		Content:           "{}",
		Markdown:          "# 待润色文档\n\n旧内容",
		Attachments:       "{}",
		CurrentRevisionID: &baseRevisionID,
		CreatedBy:         userID,
	}
	baseRevision := models.DocumentRevision{
		ID:               baseRevisionID,
		DocumentID:       docID,
		MarkdownSnapshot: doc.Markdown,
		ContentSnapshot:  "{}",
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		CreatedBy:        userID,
	}
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		TargetDocumentID: &docID,
		Status:           models.DocCreationPlanStatusConfirmed,
		Goal:             "继续润色一下这篇文档",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "rewrite_document",
		PlanJSON:         "{}",
	}
	for _, record := range []any{&collection, &doc, &baseRevision, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	_, _, _, proposal, err := svc.GeneratePlan(context.Background(), userID, planID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}

	if strings.Contains(proposal.PreviewMarkdown, "好的") ||
		strings.Contains(proposal.PreviewMarkdown, "遵照您的指示") ||
		strings.Contains(proposal.PreviewMarkdown, "我将") {
		t.Fatalf("proposal preview kept conversational preamble: %q", proposal.PreviewMarkdown)
	}
	if !strings.HasPrefix(proposal.PreviewMarkdown, "# 文档润色分析报告") {
		t.Fatalf("proposal preview = %q, want final markdown heading first", proposal.PreviewMarkdown)
	}

	var patch struct {
		MarkdownPatch markdownPatchDocument `json:"markdown_patch"`
	}
	if err := json.Unmarshal([]byte(proposal.PatchJSON), &patch); err != nil {
		t.Fatalf("proposal patch invalid JSON: %v", err)
	}
	if len(patch.MarkdownPatch.Operations) != 1 {
		t.Fatalf("patch operations = %d, want 1", len(patch.MarkdownPatch.Operations))
	}
	if strings.Contains(patch.MarkdownPatch.Operations[0].Markdown, "遵照您的指示") {
		t.Fatalf("patch markdown kept conversational preamble: %q", patch.MarkdownPatch.Operations[0].Markdown)
	}
}
