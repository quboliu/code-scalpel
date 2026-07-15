package doccreation

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

type fakeDocAgentRunner struct {
	result    *DocAgentResult
	err       error
	requests  []DocAgentRequest
	beforeRun func(DocAgentRequest)
}

func (f *fakeDocAgentRunner) RunDocCreation(_ context.Context, req DocAgentRequest) (*DocAgentResult, error) {
	f.requests = append(f.requests, req)
	if f.beforeRun != nil {
		f.beforeRun(req)
	}
	return f.result, f.err
}

func TestGeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

func TestGeneratePlanAutoAppliesGeneratedProposal(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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
		Title:             "待自动应用文档",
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
		Goal:             "自动生成重写内容",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeAuto,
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
	if proposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("proposal status = %s, want applied", proposal.Status)
	}
	if proposal.AppliedRevisionID == nil {
		t.Fatal("proposal applied revision id = nil, want generated revision")
	}
	if currentRevision == nil || currentRevision.ID != *proposal.AppliedRevisionID {
		t.Fatalf("current revision = %v, want applied revision %s", currentRevision, *proposal.AppliedRevisionID)
	}
	if currentRevision.ChangeKind != models.DocumentRevisionChangeAgentAutoApply {
		t.Fatalf("revision change kind = %s, want agent_auto_apply", currentRevision.ChangeKind)
	}
	if currentRevision.ApplyMode != models.DocumentApplyModeAuto {
		t.Fatalf("revision apply mode = %s, want auto", currentRevision.ApplyMode)
	}
	if currentRevision.ProposalID == nil || *currentRevision.ProposalID != proposal.ID {
		t.Fatalf("revision proposal id = %v, want %s", currentRevision.ProposalID, proposal.ID)
	}
	if generatedDoc.CurrentRevisionID == nil || *generatedDoc.CurrentRevisionID != currentRevision.ID {
		t.Fatalf("doc current revision = %v, want %s", generatedDoc.CurrentRevisionID, currentRevision.ID)
	}
	if generatedDoc.Markdown != currentRevision.MarkdownSnapshot {
		t.Fatalf("doc markdown = %q, want revision markdown %q", generatedDoc.Markdown, currentRevision.MarkdownSnapshot)
	}
	if generatedDoc.Markdown == doc.Markdown {
		t.Fatalf("doc markdown was not updated: %q", generatedDoc.Markdown)
	}

	var storedProposal models.DocumentChangeProposal
	if err := db.First(&storedProposal, "id = ?", proposal.ID).Error; err != nil {
		t.Fatalf("load stored proposal: %v", err)
	}
	if storedProposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("stored proposal status = %s, want applied", storedProposal.Status)
	}
	if storedProposal.AppliedRevisionID == nil || *storedProposal.AppliedRevisionID != currentRevision.ID {
		t.Fatalf("stored proposal applied revision = %v, want %s", storedProposal.AppliedRevisionID, currentRevision.ID)
	}

	var traceEventCount int64
	if err := db.Model(&models.AgentTraceEvent{}).Where("proposal_id = ?", proposal.ID).Count(&traceEventCount).Error; err != nil {
		t.Fatalf("count trace events: %v", err)
	}
	if traceEventCount == 0 {
		t.Fatal("expected persisted trace events for auto-applied proposal")
	}
}

func TestGeneratePlanBuildsProposalWithPlanContext(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	projectID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()
	templateID := uuid.New()
	templateVersionID := uuid.New()
	diagramSetID := uuid.New()

	project := models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "source-project",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
	}
	collection := models.DocumentCollection{
		ID:      uuid.New(),
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	template := models.DocumentTemplate{
		ID:                 templateID,
		Slug:               "engineering-note",
		Name:               "工程说明",
		Tags:               "[]",
		Visibility:         models.DocumentTemplateVisibilityPublic,
		PublishedVersionID: &templateVersionID,
		Status:             models.DocumentTemplateStatusActive,
	}
	templateVersion := models.DocumentTemplateVersion{
		ID:              templateVersionID,
		TemplateID:      templateID,
		VersionNo:       3,
		BodyMarkdown:    "# {{ title }}\n\n目标：{{ goal }}\n\n来源数：{{ source_project_count }}\n\n图表数：{{ diagram_template_count }}",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
	}
	diagramSet := models.DiagramSet{
		ID:              diagramSetID,
		Name:            "流程图模板",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		OwnerID:         userID,
		Visibility:      models.VisibilityPublic,
		Status:          "active",
		LatestVersionNo: 2,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collection.ID,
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
		ID:                        planID,
		UserID:                    userID,
		TargetDocumentID:          &docID,
		Status:                    models.DocCreationPlanStatusConfirmed,
		Goal:                      "生成工程说明",
		OutputLanguage:            "zh",
		SourceProjectIDs:          mustMarshalStrings([]string{projectID.String()}),
		DocumentTemplateVersionID: &templateVersionID,
		ApplyMode:                 models.DocumentApplyModeConfirm,
		WebPolicy:                 models.DocCreationWebPolicyOff,
		OperationIntent:           "rewrite_document",
		PlanJSON: mustMarshalMap(map[string]any{
			"diagram_set_ids": []string{diagramSetID.String()},
		}),
	}
	for _, record := range []any{&project, &collection, &template, &templateVersion, &diagramSet, &doc, &baseRevision, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	_, _, _, proposal, err := svc.GeneratePlan(context.Background(), userID, planID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}

	var patch struct {
		SourceProjectIDs          []string         `json:"source_project_ids"`
		DiagramSetIDs             []string         `json:"diagram_set_ids"`
		DiagramUsages             []map[string]any `json:"diagram_usages"`
		NamespaceChain            []string         `json:"namespace_chain"`
		DocumentTemplateVersionID string           `json:"document_template_version_id"`
		DocumentTemplateID        string           `json:"document_template_id"`
		DocumentTemplateSlug      string           `json:"document_template_slug"`
		DocumentTemplateName      string           `json:"document_template_name"`
		DocumentTemplateVersionNo float64          `json:"document_template_version_no"`
	}
	if err := json.Unmarshal([]byte(proposal.PatchJSON), &patch); err != nil {
		t.Fatalf("proposal patch invalid JSON: %v", err)
	}
	if len(patch.SourceProjectIDs) != 1 || patch.SourceProjectIDs[0] != projectID.String() {
		t.Fatalf("patch source_project_ids = %v, want [%s]", patch.SourceProjectIDs, projectID)
	}
	if len(patch.DiagramSetIDs) != 1 || patch.DiagramSetIDs[0] != diagramSetID.String() {
		t.Fatalf("patch diagram_set_ids = %v, want [%s]", patch.DiagramSetIDs, diagramSetID)
	}
	if len(patch.DiagramUsages) != 1 || patch.DiagramUsages[0]["diagram_set_id"] != diagramSetID.String() {
		t.Fatalf("patch diagram_usages = %v, want diagram_set_id %s", patch.DiagramUsages, diagramSetID)
	}
	if patch.DiagramUsages[0]["engine"] != "mermaid" || patch.DiagramUsages[0]["name"] != "流程图模板" {
		t.Fatalf("patch diagram_usages missing metadata: %v", patch.DiagramUsages)
	}
	if len(patch.NamespaceChain) != 2 || patch.NamespaceChain[0] != "doc" || patch.NamespaceChain[1] != "draw" {
		t.Fatalf("namespace_chain = %v, want [doc draw]", patch.NamespaceChain)
	}
	if patch.DocumentTemplateVersionID != templateVersionID.String() ||
		patch.DocumentTemplateID != templateID.String() ||
		patch.DocumentTemplateSlug != "engineering-note" ||
		patch.DocumentTemplateName != "工程说明" ||
		patch.DocumentTemplateVersionNo != 3 {
		t.Fatalf("template patch fields = %+v, want template version %s", patch, templateVersionID)
	}

	var evidenceRefs []map[string]string
	if err := json.Unmarshal([]byte(proposal.EvidenceRefs), &evidenceRefs); err != nil {
		t.Fatalf("proposal evidence_refs invalid JSON: %v", err)
	}
	if len(evidenceRefs) != 3 {
		t.Fatalf("evidence refs = %v, want project/template/diagram", evidenceRefs)
	}
	if evidenceRefs[0]["type"] != "project" || evidenceRefs[0]["project_id"] != projectID.String() {
		t.Fatalf("project evidence = %v, want project %s", evidenceRefs[0], projectID)
	}
	if evidenceRefs[1]["type"] != "document_template" || evidenceRefs[1]["template_version_id"] != templateVersionID.String() {
		t.Fatalf("template evidence = %v, want template version %s", evidenceRefs[1], templateVersionID)
	}
	if evidenceRefs[2]["type"] != "diagram_set" || evidenceRefs[2]["diagram_set_id"] != diagramSetID.String() {
		t.Fatalf("diagram evidence = %v, want diagram set %s", evidenceRefs[2], diagramSetID)
	}
}

func TestGeneratePlanUsesBoundTemplateWhenPlanHasNoTemplate(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()
	templateID := uuid.New()
	templateVersionID := uuid.New()

	collection := models.DocumentCollection{
		ID:      collectionID,
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	template := models.DocumentTemplate{
		ID:         templateID,
		Slug:       "bound-paradigm",
		Name:       "绑定范式",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	templateVersion := models.DocumentTemplateVersion{
		ID:              templateVersionID,
		TemplateID:      templateID,
		VersionNo:       2,
		BodyMarkdown:    "# {{ title }}\n\n## 范式正文\n\n目标：{{ goal }}",
		SchemaVersion:   paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:    testAgentParadigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	doc := models.Document{
		ID:                     docID,
		CollectionID:           collectionID,
		OwnerID:                userID,
		Visibility:             models.DocumentVisibilityPrivate,
		Title:                  "已有文档",
		Tags:                   "[]",
		Content:                "{}",
		Markdown:               "# 已有文档\n\n旧内容",
		Attachments:            "{}",
		BoundTemplateVersionID: &templateVersionID,
		CurrentRevisionID:      &baseRevisionID,
		CreatedBy:              userID,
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
		Goal:             "重写已有文档",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "rewrite_document",
		PlanJSON:         "{}",
	}
	for _, record := range []any{&collection, &template, &templateVersion, &doc, &baseRevision, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	_, _, _, proposal, err := svc.GeneratePlan(context.Background(), userID, planID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}

	var patch struct {
		DocumentTemplateVersionID string  `json:"document_template_version_id"`
		DocumentTemplateID        string  `json:"document_template_id"`
		DocumentTemplateSlug      string  `json:"document_template_slug"`
		DocumentTemplateName      string  `json:"document_template_name"`
		DocumentTemplateVersionNo float64 `json:"document_template_version_no"`
	}
	if err := json.Unmarshal([]byte(proposal.PatchJSON), &patch); err != nil {
		t.Fatalf("proposal patch invalid JSON: %v", err)
	}
	if patch.DocumentTemplateVersionID != templateVersionID.String() ||
		patch.DocumentTemplateID != templateID.String() ||
		patch.DocumentTemplateSlug != "bound-paradigm" ||
		patch.DocumentTemplateName != "绑定范式" ||
		patch.DocumentTemplateVersionNo != 2 {
		t.Fatalf("template patch fields = %+v, want bound template version %s", patch, templateVersionID)
	}

	var evidenceRefs []map[string]string
	if err := json.Unmarshal([]byte(proposal.EvidenceRefs), &evidenceRefs); err != nil {
		t.Fatalf("proposal evidence_refs invalid JSON: %v", err)
	}
	if len(evidenceRefs) != 1 {
		t.Fatalf("evidence refs = %v, want bound template only", evidenceRefs)
	}
	if evidenceRefs[0]["type"] != "document_template" || evidenceRefs[0]["template_version_id"] != templateVersionID.String() {
		t.Fatalf("template evidence = %v, want bound template version %s", evidenceRefs[0], templateVersionID)
	}
	if !strings.Contains(proposal.PreviewMarkdown, "文档模板：绑定范式 v2") {
		t.Fatalf("proposal preview missing bound template source scope:\n%s", proposal.PreviewMarkdown)
	}
}

func TestResolvePlanWritingParadigmPrefersPlanTemplate(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	planTemplateID := uuid.New()
	planTemplateVersionID := uuid.New()
	boundTemplateID := uuid.New()
	boundTemplateVersionID := uuid.New()

	planTemplate := models.DocumentTemplate{
		ID:         planTemplateID,
		Slug:       "plan-paradigm",
		Name:       "Plan 范式",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	planTemplateVersion := models.DocumentTemplateVersion{
		ID:              planTemplateVersionID,
		TemplateID:      planTemplateID,
		VersionNo:       1,
		BodyMarkdown:    "# Plan 范式",
		SchemaVersion:   paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:    testAgentParadigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	boundTemplate := models.DocumentTemplate{
		ID:         boundTemplateID,
		Slug:       "bound-paradigm",
		Name:       "绑定范式",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	boundTemplateVersion := models.DocumentTemplateVersion{
		ID:              boundTemplateVersionID,
		TemplateID:      boundTemplateID,
		VersionNo:       1,
		BodyMarkdown:    "# 绑定范式",
		SchemaVersion:   paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:    testAgentParadigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	for _, record := range []any{&planTemplate, &planTemplateVersion, &boundTemplate, &boundTemplateVersion} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	plan := models.DocCreationPlan{DocumentTemplateVersionID: &planTemplateVersionID}
	doc := models.Document{BoundTemplateVersionID: &boundTemplateVersionID}
	resolved, err := svc.resolvePlanWritingParadigmWithRepo(NewGormRepository(db), userID, &plan, &doc)
	if err != nil {
		t.Fatalf("resolvePlanWritingParadigmWithRepo: %v", err)
	}
	if resolved == nil || resolved.ID != planTemplateVersionID {
		t.Fatalf("resolved template = %+v, want plan template %s", resolved, planTemplateVersionID)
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
	svc := NewService(NewGormRepository(db)).WithDocAgentRunner(runner)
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
	svc := NewService(NewGormRepository(db)).WithDocAgentRunner(runner)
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
