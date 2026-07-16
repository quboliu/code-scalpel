package doccreation

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestDocAgentInputBuildsFullDocumentGoalForRewrite(t *testing.T) {
	req := DocAgentRequest{
		Plan: &models.DocCreationPlan{
			ID:              uuid.New(),
			Goal:            "继续润色一下这篇文档",
			OutputLanguage:  "zh",
			ApplyMode:       models.DocumentApplyModeConfirm,
			WebPolicy:       models.DocCreationWebPolicyOff,
			OperationIntent: "rewrite_document",
			PlanJSON:        "{}",
		},
		Document: &models.Document{
			ID:       uuid.New(),
			Title:    "接口设计说明",
			Markdown: "# 接口设计说明\n\n这段文字需要更清晰。",
		},
		OperationType: models.DocumentProposalOpReplaceDocument,
	}

	input := docAgentInput(req)
	goal, ok := input["goal"].(string)
	if !ok {
		t.Fatalf("goal type = %T, want string", input["goal"])
	}
	for _, fragment := range []string{
		"【修改要求】",
		"继续润色一下这篇文档",
		"【当前文档开始】",
		"# 接口设计说明",
		"这段文字需要更清晰。",
		"【当前文档结束】",
		"只输出修改后的完整 Markdown 文档",
		"不要输出分析报告",
		"不要输出建议清单",
	} {
		if !strings.Contains(goal, fragment) {
			t.Fatalf("goal missing %q:\n%s", fragment, goal)
		}
	}
}

func TestPrepareDocAgentRequestBuildsCreateContextWithoutTarget(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	projectID := uuid.New()
	diagramSetID := uuid.New()
	planID := uuid.New()

	project := models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "source-project",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
	}
	diagramSet := models.DiagramSet{
		ID:              diagramSetID,
		Name:            "架构总览图",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		OwnerID:         userID,
		Visibility:      models.VisibilityPublic,
		Status:          "active",
		LatestVersionNo: 1,
	}
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		Status:           models.DocCreationPlanStatusConfirmed,
		Goal:             "生成一份新的架构说明",
		OutputLanguage:   "zh",
		SourceProjectIDs: mustMarshalStrings([]string{projectID.String()}),
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON: mustMarshalMap(map[string]any{
			"diagram_set_ids": []string{diagramSetID.String()},
		}),
	}
	for _, record := range []any{&project, &diagramSet, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	req, err := svc.prepareDocAgentRequest(userID, planID)
	if err != nil {
		t.Fatalf("prepareDocAgentRequest: %v", err)
	}
	if req.Plan == nil || req.Plan.ID != planID {
		t.Fatalf("Plan = %+v, want %s", req.Plan, planID)
	}
	if req.Document == nil {
		t.Fatal("Document = nil, want temporary draft document")
	}
	if req.Document.ID != uuid.Nil {
		t.Fatalf("Document.ID = %s, want nil uuid for temporary document", req.Document.ID)
	}
	if req.Document.Title != "生成一份新的架构说明" || req.Document.Markdown != "" || req.Document.Content != "{}" {
		t.Fatalf("Document = %+v, want title from goal and empty markdown/content", req.Document)
	}
	if req.CurrentRevision != nil {
		t.Fatalf("CurrentRevision = %+v, want nil for create without target", req.CurrentRevision)
	}
	if req.OperationType != models.DocumentProposalOpReplaceDocument {
		t.Fatalf("OperationType = %s, want %s", req.OperationType, models.DocumentProposalOpReplaceDocument)
	}
	if len(req.SourceProjectIDs) != 1 || req.SourceProjectIDs[0] != projectID.String() {
		t.Fatalf("SourceProjectIDs = %v, want [%s]", req.SourceProjectIDs, projectID)
	}
	if len(req.DiagramSetIDs) != 1 || req.DiagramSetIDs[0] != diagramSetID.String() {
		t.Fatalf("DiagramSetIDs = %v, want [%s]", req.DiagramSetIDs, diagramSetID)
	}

	var documentCount int64
	if err := db.Model(&models.Document{}).Count(&documentCount).Error; err != nil {
		t.Fatalf("count documents: %v", err)
	}
	if documentCount != 0 {
		t.Fatalf("documents created = %d, want 0 for read-only agent request preview", documentCount)
	}
	var revisionCount int64
	if err := db.Model(&models.DocumentRevision{}).Count(&revisionCount).Error; err != nil {
		t.Fatalf("count revisions: %v", err)
	}
	if revisionCount != 0 {
		t.Fatalf("revisions created = %d, want 0 for read-only agent request preview", revisionCount)
	}
	var storedPlan models.DocCreationPlan
	if err := db.First(&storedPlan, "id = ?", planID).Error; err != nil {
		t.Fatalf("load stored plan: %v", err)
	}
	if storedPlan.TargetDocumentID != nil {
		t.Fatalf("stored plan target document = %v, want nil after read-only preview", storedPlan.TargetDocumentID)
	}
	if storedPlan.Status != models.DocCreationPlanStatusConfirmed {
		t.Fatalf("stored plan status = %s, want confirmed after read-only preview", storedPlan.Status)
	}
}
