package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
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

type fakeSpacePublisher struct {
	projectID uuid.UUID
	userID    uuid.UUID
	req       spaceapi.PublishGeneratedMarkdownRequest
	item      *models.ProjectSpaceItem
	revision  *models.ProjectSpaceRevision
	err       error
}

func (f *fakeSpacePublisher) PublishGeneratedMarkdown(_ context.Context, projectID, userID uuid.UUID, req spaceapi.PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	f.projectID = projectID
	f.userID = userID
	f.req = req
	if f.err != nil {
		return nil, nil, f.err
	}
	return f.item, f.revision, nil
}

type fakeDiagramAssetPublisher struct {
	createReq  CreateDiagramAssetRequest
	versionReq CreateDiagramAssetVersionRequest
	userID     uuid.UUID
	diagram    *models.DiagramSet
	version    *models.DiagramSetVersion
	err        error
}

type fakeWebSearchAdapter struct {
	query string
	items []WebSearchResult
	err   error
}

func (f *fakeWebSearchAdapter) ProviderName() string { return "fake_search" }

func (f *fakeWebSearchAdapter) Search(_ context.Context, req WebSearchRequest) ([]WebSearchResult, error) {
	f.query = req.Query
	if f.err != nil {
		return nil, f.err
	}
	return f.items, nil
}

type fakeWebSnapshotFetcher struct {
	items map[string]FetchedWebSnapshot
}

func (f *fakeWebSnapshotFetcher) Fetch(_ context.Context, rawURL string) (FetchedWebSnapshot, error) {
	if item, ok := f.items[rawURL]; ok {
		return item, nil
	}
	return FetchedWebSnapshot{
		FinalURL:      rawURL,
		Title:         "Fetched",
		HTTPStatus:    200,
		ContentType:   "text/html",
		ContentSHA256: "hash",
		Text:          "snapshot text",
		Excerpt:       "snapshot text",
	}, nil
}

func (f *fakeDiagramAssetPublisher) CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	f.createReq = req
	f.userID = userID
	if f.err != nil {
		return nil, f.err
	}
	if f.diagram != nil {
		return f.diagram, nil
	}
	id := uuid.New()
	return &models.DiagramSet{
		ID:         id,
		Name:       req.Name,
		Engine:     req.Engine,
		Source:     req.Source,
		SourceKind: models.DiagramSourceAIGenerated,
		OwnerID:    userID,
	}, nil
}

func (f *fakeDiagramAssetPublisher) CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error) {
	f.versionReq = req
	if f.err != nil {
		return nil, f.err
	}
	if f.version != nil {
		return f.version, nil
	}
	return &models.DiagramSetVersion{
		ID:           uuid.New(),
		DiagramSetID: diagramSetID,
		VersionNo:    1,
		Title:        req.Title,
		TemplateBody: req.TemplateBody,
		CreatedBy:    &userID,
	}, nil
}

type docCreationProposalFixture struct {
	UserID         uuid.UUID
	DocumentID     uuid.UUID
	BaseRevisionID uuid.UUID
	ProposalID     uuid.UUID
}

func seedDocCreationProposalFixture(t *testing.T, db *gorm.DB, baseMarkdown, patchJSON, previewMarkdown string) docCreationProposalFixture {
	t.Helper()
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	proposalID := uuid.New()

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
		Title:             "结构化 Patch 文档",
		Tags:              "[]",
		Content:           "{}",
		Markdown:          baseMarkdown,
		Attachments:       "{}",
		CurrentRevisionID: &baseRevisionID,
		CreatedBy:         userID,
	}
	baseRevision := models.DocumentRevision{
		ID:               baseRevisionID,
		DocumentID:       docID,
		MarkdownSnapshot: baseMarkdown,
		ContentSnapshot:  "{}",
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		CreatedBy:        userID,
	}
	proposal := models.DocumentChangeProposal{
		ID:              proposalID,
		DocumentID:      docID,
		BaseRevisionID:  &baseRevisionID,
		Status:          models.DocumentProposalStatusPending,
		OperationType:   models.DocumentProposalOpReplaceDocument,
		PatchJSON:       patchJSON,
		PreviewMarkdown: previewMarkdown,
		Summary:         "结构化 patch 测试",
		EvidenceRefs:    "[]",
		CreatedBy:       userID,
	}
	for _, record := range []any{&collection, &doc, &baseRevision, &proposal} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}
	return docCreationProposalFixture{
		UserID:         userID,
		DocumentID:     docID,
		BaseRevisionID: baseRevisionID,
		ProposalID:     proposalID,
	}
}

func stringPtr(value string) *string {
	return &value
}

func TestNormalizeTagsTrimsAndDedupes(t *testing.T) {
	got := normalizeTags([]string{" arch ", "", "doc", "arch", " doc "})

	var tags []string
	if err := json.Unmarshal([]byte(got), &tags); err != nil {
		t.Fatalf("normalizeTags returned invalid JSON: %v", err)
	}

	want := []string{"arch", "doc"}
	if len(tags) != len(want) {
		t.Fatalf("got %v want %v", tags, want)
	}
	for i := range want {
		if tags[i] != want[i] {
			t.Fatalf("got %v want %v", tags, want)
		}
	}
}

func TestOperationTypeForIntent(t *testing.T) {
	cases := []struct {
		intent string
		want   string
	}{
		{"", models.DocumentProposalOpReplaceDocument},
		{"create", models.DocumentProposalOpReplaceDocument},
		{"rewrite_document", models.DocumentProposalOpReplaceDocument},
		{"append_section", models.DocumentProposalOpAppendSection},
		{"replace_section", models.DocumentProposalOpReplaceSection},
	}

	for _, c := range cases {
		if got := operationTypeForIntent(c.intent); got != c.want {
			t.Fatalf("operationTypeForIntent(%q) = %q, want %q", c.intent, got, c.want)
		}
	}
}

func TestRenderProposalPreviewPreservesAppendBase(t *testing.T) {
	plan := &models.DocCreationPlan{Goal: "补充验证方案"}
	doc := &models.Document{Title: "实施计划", Markdown: "# 实施计划\n\n已有正文"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpAppendSection, nil, nil)

	if !strings.HasPrefix(got, "# 实施计划\n\n已有正文") {
		t.Fatalf("append preview must preserve existing markdown, got:\n%s", got)
	}
	if !strings.Contains(got, "## 补充验证方案") {
		t.Fatalf("append preview must add target section, got:\n%s", got)
	}
}

func TestRenderProposalPreviewReplaceDocumentIncludesTraceNotice(t *testing.T) {
	plan := &models.DocCreationPlan{Goal: "生成跨项目设计文档"}
	doc := &models.Document{Title: "跨项目设计"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil, nil)

	for _, fragment := range []string{"# 跨项目设计", "## 创作目标", "## 证据与过程", "MVP 阶段尚未接入"} {
		if !strings.Contains(got, fragment) {
			t.Fatalf("replace preview missing %q, got:\n%s", fragment, got)
		}
	}
}

func TestRenderProposalPreviewIncludesSourceScope(t *testing.T) {
	plan := &models.DocCreationPlan{
		Goal:             "生成跨项目设计文档",
		SourceProjectIDs: mustMarshalStrings([]string{uuid.NewString(), uuid.NewString()}),
	}
	doc := &models.Document{Title: "跨项目设计"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil, nil)

	if !strings.Contains(got, "## 来源范围") {
		t.Fatalf("preview missing source scope section, got:\n%s", got)
	}
	if !strings.Contains(got, "已选择 2 个项目作为生成来源") {
		t.Fatalf("preview missing source count, got:\n%s", got)
	}
}

func TestRenderProposalPreviewUsesDocumentTemplate(t *testing.T) {
	plan := &models.DocCreationPlan{
		Goal:             "生成跨项目设计文档",
		SourceProjectIDs: mustMarshalStrings([]string{uuid.NewString()}),
	}
	doc := &models.Document{Title: "跨项目设计"}
	template := &templateVersionRecord{
		ID:           uuid.New(),
		TemplateID:   uuid.New(),
		TemplateSlug: "tech-design",
		TemplateName: "技术设计",
		VersionNo:    3,
		BodyMarkdown: "# {{ title }}\n\n## 背景与目标\n\n{{ goal }}\n\n" +
			"## 图表\n\n已选 {{ diagram_template_count }} 个图表模板。",
	}
	diagramRef := diagramReference{
		ID:              uuid.NewString(),
		Name:            "服务调用流程",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		SourceKind:      string(models.DiagramSourceBuiltin),
		LatestVersionNo: 1,
	}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, template, []diagramReference{diagramRef})

	for _, fragment := range []string{
		"# 跨项目设计",
		"## 背景与目标",
		"生成跨项目设计文档",
		"已选 1 个图表模板",
		"## 图表草案",
		"```mermaid",
		"flowchart TD",
		"## 生成上下文",
		"文档模板：技术设计 v3",
		"已选择 1 个图表模板作为图表格式参考",
	} {
		if !strings.Contains(got, fragment) {
			t.Fatalf("template preview missing %q, got:\n%s", fragment, got)
		}
	}
}

func TestSourceProjectIDsFromPatch(t *testing.T) {
	first := uuid.NewString()
	second := uuid.NewString()
	raw := mustMarshalMap(map[string]any{
		"source_project_ids": []string{" " + first + " ", second, first, ""},
	})

	got := sourceProjectIDsFromPatch(raw)

	if len(got) != 2 {
		t.Fatalf("got %v want two ids", got)
	}
	if got[0] != first || got[1] != second {
		t.Fatalf("got %v want [%s %s]", got, first, second)
	}
}

func TestDiagramSetIDsFromPlanJSON(t *testing.T) {
	first := uuid.NewString()
	second := uuid.NewString()
	raw := mustMarshalMap(map[string]any{
		"diagram_set_ids": []string{" " + first + " ", second, first, ""},
	})

	got := diagramSetIDsFromPlanJSON(raw)

	if len(got) != 2 {
		t.Fatalf("got %v want two ids", got)
	}
	if got[0] != first || got[1] != second {
		t.Fatalf("got %v want [%s %s]", got, first, second)
	}
}

func TestSourceEvidenceRefs(t *testing.T) {
	projectID := uuid.NewString()

	raw := sourceEvidenceRefs([]string{projectID})

	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		t.Fatalf("sourceEvidenceRefs returned invalid JSON: %v", err)
	}
	if len(refs) != 1 {
		t.Fatalf("got %v want one ref", refs)
	}
	if refs[0]["type"] != "project" || refs[0]["project_id"] != projectID {
		t.Fatalf("unexpected refs: %v", refs)
	}
	if refs[0]["citation_id"] != "wd-1" || refs[0]["label"] == "" || refs[0]["summary"] == "" {
		t.Fatalf("expected citation fields, got %v", refs[0])
	}
}

func TestGenerationEvidenceRefsIncludesTemplates(t *testing.T) {
	projectID := uuid.NewString()
	diagramSetID := uuid.NewString()
	template := &templateVersionRecord{
		ID:           uuid.New(),
		TemplateID:   uuid.New(),
		TemplateSlug: "prd",
		TemplateName: "PRD",
	}

	raw := generationEvidenceRefs([]string{projectID}, template, []string{diagramSetID})

	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		t.Fatalf("generationEvidenceRefs returned invalid JSON: %v", err)
	}
	if len(refs) != 3 {
		t.Fatalf("got %v want three refs", refs)
	}
	if refs[1]["type"] != "document_template" || refs[1]["template_version_id"] != template.ID.String() {
		t.Fatalf("unexpected template ref: %v", refs)
	}
	if refs[2]["type"] != "diagram_set" || refs[2]["diagram_set_id"] != diagramSetID {
		t.Fatalf("unexpected diagram ref: %v", refs)
	}
	for index, ref := range refs {
		if ref["citation_id"] == "" || ref["title"] == "" || ref["reference"] == "" {
			t.Fatalf("ref %d missing citation card fields: %v", index, ref)
		}
	}
}

func TestEnsureCitationFootnotesInMarkdown(t *testing.T) {
	projectID := uuid.NewString()
	raw := generationEvidenceRefs([]string{projectID}, nil, nil)

	got := ensureCitationFootnotesInMarkdown("# 标题\n\n正文", raw)

	if !strings.Contains(got, "## 引用与证据") || !strings.Contains(got, "[^wd-1]") || !strings.Contains(got, "[^wd-1]:") {
		t.Fatalf("citation footnotes missing:\n%s", got)
	}
	again := ensureCitationFootnotesInMarkdown(got, raw)
	if strings.Count(again, "[^wd-1]:") != 1 {
		t.Fatalf("citation footnotes duplicated:\n%s", again)
	}
}

func TestCreateTemplateFromDraftSanitizesWorkbenchProvenance(t *testing.T) {
	db := newDocCreationTestDB(t)
	projectID := uuid.NewString()
	diagramID := uuid.NewString()
	markdown := "# 项目专用标题\n\n" +
		"正文引用项目 " + projectID + " [^wd-1]\n\n" +
		"api_key = sk-live-template-secret\n\n" +
		"<!-- workbench-doc-diagram: " + diagramID + " -->\n" +
		"```mermaid\nflowchart TD\nA-->B\n```\n\n" +
		"## 引用与证据\n\n" +
		"本文生成时使用以下系统证据：项目 [^wd-1]。\n\n" +
		"[^wd-1]: 项目来源 " + projectID
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")
	svc := NewService(db)

	template, version, sanitized, removed, dlpRun, dlpFindings, err := svc.CreateTemplateFromDraft(context.Background(), fixture.UserID, fixture.DocumentID, CreateTemplateFromDraftRequest{
		Name:        "泛化模板",
		Slug:        "generalized-template",
		Description: "从成功文档生成",
		Sanitize:    true,
		Tags:        []string{"stage10"},
	})
	if err != nil {
		t.Fatalf("CreateTemplateFromDraft: %v", err)
	}
	if template.Visibility != models.DocumentTemplateVisibilityPrivate || template.OwnerID != fixture.UserID {
		t.Fatalf("unexpected template ownership: %+v", template)
	}
	if template.DefaultVersionID == nil || *template.DefaultVersionID != version.ID {
		t.Fatalf("default_version_id = %v, want %s", template.DefaultVersionID, version.ID)
	}
	if !sanitized || len(removed) == 0 {
		t.Fatalf("expected sanitizer markers, sanitized=%v removed=%v", sanitized, removed)
	}
	if dlpRun == nil {
		t.Fatalf("expected DLP scan run")
	}
	if len(dlpFindings) == 0 {
		t.Fatalf("expected DLP findings for project UUID and provenance")
	}
	if !strings.Contains(version.BodyMarkdown, "# {{ title }}") {
		t.Fatalf("template title was not generalized:\n%s", version.BodyMarkdown)
	}
	for _, forbidden := range []string{projectID, diagramID, "sk-live-template-secret", "workbench-doc-diagram", "[^wd-1]:"} {
		if strings.Contains(version.BodyMarkdown, forbidden) {
			t.Fatalf("template body still contains %q:\n%s", forbidden, version.BodyMarkdown)
		}
	}
	templates, total, err := svc.ListTemplates(fixture.UserID, "")
	if err != nil {
		t.Fatalf("ListTemplates: %v", err)
	}
	if total != 1 || templates[0].ID != version.ID {
		t.Fatalf("ListTemplates total=%d templates=%+v, want version %s", total, templates, version.ID)
	}
}

func TestCreatePlanAddsTemplateRecommendation(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	template := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "prd",
		Name:       "PRD",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	version := models.DocumentTemplateVersion{
		ID:              uuid.New(),
		TemplateID:      template.ID,
		VersionNo:       1,
		BodyMarkdown:    "# {{ title }}",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	if err := db.Create(&template).Error; err != nil {
		t.Fatalf("create template: %v", err)
	}
	if err := db.Create(&version).Error; err != nil {
		t.Fatalf("create template version: %v", err)
	}

	plan, err := svc.CreatePlan(userID, CreatePlanRequest{
		Goal:     "生成 PRD",
		PlanJSON: json.RawMessage(`{"ui_mode":"live"}`),
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(plan.PlanJSON), &payload); err != nil {
		t.Fatalf("plan_json invalid: %v", err)
	}
	recommendation, ok := payload["template_recommendation"].(map[string]any)
	if !ok {
		t.Fatalf("missing template_recommendation: %v", payload)
	}
	if recommendation["template_version_id"] != version.ID.String() || recommendation["selected"] != false {
		t.Fatalf("unexpected recommendation: %v", recommendation)
	}
}

func TestScanDraftDLPReturnsRedactedPreviewWithoutMutatingDraft(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	markdown := "# Draft\n\napi_key = sk-live-secret\n客户名：Acme Private Bank\n"
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")

	run, findings, redacted, err := svc.ScanDraftDLP(context.Background(), fixture.UserID, fixture.DocumentID, DLPScanDraftRequest{})
	if err != nil {
		t.Fatalf("ScanDraftDLP: %v", err)
	}
	if run.Scope != models.DLPScanScopeDraft || run.Mode != models.DLPScanModeScan {
		t.Fatalf("run scope/mode = %s/%s", run.Scope, run.Mode)
	}
	if !strings.Contains(run.MetadataJSON, "semantic_reviewer_status") {
		t.Fatalf("run metadata missing semantic reviewer status: %s", run.MetadataJSON)
	}
	if len(findings) < 2 {
		t.Fatalf("findings len = %d, want at least 2", len(findings))
	}
	for _, raw := range []string{"sk-live-secret", "Acme Private Bank"} {
		if strings.Contains(redacted, raw) {
			t.Fatalf("redacted markdown still contains %q:\n%s", raw, redacted)
		}
		for _, finding := range findings {
			if strings.Contains(finding.RedactedPreview, raw) || strings.Contains(finding.Replacement, raw) {
				t.Fatalf("finding leaks %q: %+v", raw, finding)
			}
		}
	}
	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	if doc.Markdown != markdown {
		t.Fatalf("scan mutated markdown:\n%s", doc.Markdown)
	}
}

func TestRedactDraftDLPApplyCreatesRevision(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	markdown := "# Draft\n\npassword: topsecret123\n"
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")

	run, findings, redacted, revision, err := svc.RedactDraftDLP(context.Background(), fixture.UserID, fixture.DocumentID, DLPRedactDraftRequest{Apply: true})
	if err != nil {
		t.Fatalf("RedactDraftDLP: %v", err)
	}
	if run.Mode != models.DLPScanModeRedact || len(findings) == 0 {
		t.Fatalf("unexpected DLP result: run=%+v findings=%+v", run, findings)
	}
	if revision == nil {
		t.Fatalf("expected applied revision")
	}
	if strings.Contains(redacted, "topsecret123") || strings.Contains(revision.MarkdownSnapshot, "topsecret123") {
		t.Fatalf("redaction did not remove secret: %q", revision.MarkdownSnapshot)
	}
	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("current_revision_id = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}
}

func TestRunPlanWebSearchRedactsQueryAndPersistsSnapshots(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	planID := uuid.New()
	adapter := &fakeWebSearchAdapter{
		items: []WebSearchResult{{
			Title:   "External reference",
			URL:     "https://example.com/reference",
			Snippet: "Reference snippet",
		}},
	}
	fetcher := &fakeWebSnapshotFetcher{items: map[string]FetchedWebSnapshot{
		"https://example.com/reference": {
			FinalURL:      "https://example.com/reference",
			Title:         "Reference Title",
			HTTPStatus:    200,
			ContentType:   "text/html",
			ContentSHA256: "abc123",
			Text:          "Reference Title Body",
			Excerpt:       "Reference Title Body",
		},
	}}
	svc := NewService(db).WithWebSearchAdapter(adapter).WithWebSnapshotFetcher(fetcher)
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "查询 api_key = sk-live-secret 的公开资料",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyAsk,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}

	run, snapshots, err := svc.RunPlanWebSearch(context.Background(), userID, planID, WebSearchPlanRequest{MaxResults: 3})
	if err != nil {
		t.Fatalf("RunPlanWebSearch: %v", err)
	}
	if strings.Contains(adapter.query, "sk-live-secret") || strings.Contains(run.Query, "sk-live-secret") {
		t.Fatalf("web search query leaked raw secret: adapter=%q run=%q", adapter.query, run.Query)
	}
	if run.Status != models.DocWebSearchStatusCompleted || run.DLPScanRunID == nil {
		t.Fatalf("unexpected run: %+v", run)
	}
	if len(snapshots) != 1 || snapshots[0].ContentSHA256 != "abc123" || snapshots[0].Status != models.DocWebSnapshotStatusFetched {
		t.Fatalf("snapshots = %+v", snapshots)
	}
	var storedPlan models.DocCreationPlan
	if err := db.First(&storedPlan, "id = ?", planID).Error; err != nil {
		t.Fatalf("load plan: %v", err)
	}
	if !strings.Contains(storedPlan.PlanJSON, run.ID.String()) || !strings.Contains(storedPlan.PlanJSON, snapshots[0].ID.String()) {
		t.Fatalf("plan_json missing web evidence: %s", storedPlan.PlanJSON)
	}
}

func TestRunPlanWebSearchRejectsOffPolicy(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "查询资料",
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
	_, _, err := NewService(db).RunPlanWebSearch(context.Background(), userID, plan.ID, WebSearchPlanRequest{})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("RunPlanWebSearch err = %v, want ErrInvalidRequest", err)
	}
}

func TestDiscoverPlanProjectsReturnsExplainableCandidates(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	planID := uuid.New()
	authProject := models.Project{
		ID:          uuid.New(),
		OwnerID:     userID,
		Name:        "auth-service",
		Description: "OAuth login token service",
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/auth-service",
		Language:    "go",
	}
	billingProject := models.Project{
		ID:          uuid.New(),
		OwnerID:     uuid.New(),
		Name:        "billing-public",
		Description: "Invoice and payment module",
		Visibility:  models.VisibilityPublic,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/billing",
		Language:    "typescript",
	}
	privateOther := models.Project{
		ID:          uuid.New(),
		OwnerID:     uuid.New(),
		Name:        "private-auth-shadow",
		Description: "auth private project owned by someone else",
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/private-auth",
		Language:    "go",
	}
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "生成 auth token login 设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	for _, record := range []any{&authProject, &billingProject, &privateOther, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	updatedPlan, candidates, err := svc.DiscoverPlanProjects(userID, planID, DiscoverProjectsRequest{Limit: 5, IncludePublic: true})
	if err != nil {
		t.Fatalf("DiscoverPlanProjects: %v", err)
	}
	if len(candidates) == 0 || candidates[0].Project.ID != authProject.ID {
		t.Fatalf("candidates = %+v, want auth project first", candidates)
	}
	for _, candidate := range candidates {
		if candidate.Project.ID == privateOther.ID {
			t.Fatalf("discovery leaked another user's private project: %+v", candidates)
		}
		if candidate.Reason == "" || len(candidate.Evidence) == 0 {
			t.Fatalf("candidate missing explanation: %+v", candidate)
		}
	}
	if !strings.Contains(updatedPlan.PlanJSON, "auto_project_discovery") || !strings.Contains(updatedPlan.PlanJSON, authProject.ID.String()) {
		t.Fatalf("plan_json missing discovery payload: %s", updatedPlan.PlanJSON)
	}
}

func TestValidatePublicHTTPURLRejectsPrivateTargets(t *testing.T) {
	for _, rawURL := range []string{
		"http://127.0.0.1/admin",
		"http://localhost/admin",
		"http://10.0.0.1/metadata",
		"file:///etc/passwd",
	} {
		if err := validatePublicHTTPURL(context.Background(), rawURL); !errors.Is(err, ErrInvalidRequest) {
			t.Fatalf("validatePublicHTTPURL(%q) err = %v, want ErrInvalidRequest", rawURL, err)
		}
	}
}

func TestCommentThreadsRespectCommenterPermissions(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# Draft", "{}", "# Preview")
	commenterID := uuid.New()
	viewerID := uuid.New()
	for _, collaborator := range []models.DocumentCollaborator{
		{ID: uuid.New(), DocumentID: fixture.DocumentID, UserID: commenterID, Role: models.DocumentCollaboratorCommenter},
		{ID: uuid.New(), DocumentID: fixture.DocumentID, UserID: viewerID, Role: models.DocumentCollaboratorViewer},
	} {
		if err := db.Create(&collaborator).Error; err != nil {
			t.Fatalf("create collaborator: %v", err)
		}
	}

	thread, comments, err := svc.CreateCommentThread(commenterID, fixture.DocumentID, CreateCommentThreadRequest{
		AnchorType: models.DocumentCommentAnchorDocument,
		AnchorJSON: json.RawMessage(`{"type":"document"}`),
		Body:       "这里需要补证据",
	})
	if err != nil {
		t.Fatalf("CreateCommentThread: %v", err)
	}
	if thread.CreatedBy != commenterID || len(comments) != 1 {
		t.Fatalf("unexpected thread/comments: %+v %+v", thread, comments)
	}
	if _, _, err := svc.CreateCommentThread(viewerID, fixture.DocumentID, CreateCommentThreadRequest{Body: "viewer comment"}); !errors.Is(err, ErrForbidden) {
		t.Fatalf("viewer CreateCommentThread err = %v, want ErrForbidden", err)
	}
	thread, comments, err = svc.ReplyCommentThread(commenterID, thread.ID, ReplyCommentRequest{Body: "补充说明"})
	if err != nil {
		t.Fatalf("ReplyCommentThread: %v", err)
	}
	if len(comments) != 2 {
		t.Fatalf("comments len = %d, want 2", len(comments))
	}
	thread, _, err = svc.ResolveCommentThread(fixture.UserID, thread.ID)
	if err != nil {
		t.Fatalf("ResolveCommentThread: %v", err)
	}
	if thread.Status != models.DocumentCommentThreadStatusResolved || thread.ResolvedBy == nil || *thread.ResolvedBy != fixture.UserID {
		t.Fatalf("thread resolve = %+v", thread)
	}
}

func TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist(t *testing.T) {
	if got := proposalNamespaceChain(nil); len(got) != 1 || got[0] != "doc" {
		t.Fatalf("proposalNamespaceChain(nil) = %v, want [doc]", got)
	}
	got := proposalNamespaceChain([]string{uuid.NewString()})
	if len(got) != 2 || got[0] != "doc" || got[1] != "draw" {
		t.Fatalf("proposalNamespaceChain(diagram) = %v, want [doc draw]", got)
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

func TestApplyProposalUsesStructuredAppendSectionPatch(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	patchJSON := mustMarshalMap(map[string]any{
		"markdown_patch": markdownPatchDocument{
			Format: markdownPatchFormatV1,
			Operations: []markdownPatchOperation{{
				Op:       models.DocumentProposalOpAppendSection,
				Heading:  "新增章节",
				Markdown: "## 新增章节\n\n这是结构化追加内容。",
			}},
		},
	})
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档\n\n已有内容", patchJSON, "# 错误预览不应被使用")

	_, revision, doc, err := svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}

	want := "# 原文档\n\n已有内容\n\n## 新增章节\n\n这是结构化追加内容。"
	if revision.MarkdownSnapshot != want {
		t.Fatalf("revision markdown = %q, want %q", revision.MarkdownSnapshot, want)
	}
	if doc.Markdown != want {
		t.Fatalf("document markdown = %q, want %q", doc.Markdown, want)
	}
}

func TestApplyProposalMarksStructuredReplaceSectionConflict(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	patchJSON := mustMarshalMap(map[string]any{
		"markdown_patch": markdownPatchDocument{
			Format: markdownPatchFormatV1,
			Operations: []markdownPatchOperation{{
				Op:       models.DocumentProposalOpReplaceSection,
				Heading:  "不存在的章节",
				Markdown: "## 不存在的章节\n\n替换内容。",
			}},
		},
	})
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档\n\n## 已有章节\n\n内容", patchJSON, "# 错误预览不应被使用")

	_, _, _, err := svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("ApplyProposal error = %v, want ErrProposalConflict", err)
	}

	var stored models.DocumentChangeProposal
	if err := db.First(&stored, "id = ?", fixture.ProposalID).Error; err != nil {
		t.Fatalf("load proposal: %v", err)
	}
	if stored.Status != models.DocumentProposalStatusConflicted {
		t.Fatalf("proposal status = %s, want conflicted", stored.Status)
	}
	var revisionCount int64
	if err := db.Model(&models.DocumentRevision{}).Where("proposal_id = ?", fixture.ProposalID).Count(&revisionCount).Error; err != nil {
		t.Fatalf("count revisions: %v", err)
	}
	if revisionCount != 0 {
		t.Fatalf("revision count = %d, want 0", revisionCount)
	}
}

func TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Legacy Preview\n\n旧 proposal 仍按 preview 应用。")

	_, revision, doc, err := svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}

	want := "# Legacy Preview\n\n旧 proposal 仍按 preview 应用。"
	if revision.MarkdownSnapshot != want {
		t.Fatalf("revision markdown = %q, want %q", revision.MarkdownSnapshot, want)
	}
	if doc.Markdown != want {
		t.Fatalf("document markdown = %q, want %q", doc.Markdown, want)
	}
}

func TestGetProposalTraceReturnsOwnedSessionSteps(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	sessionID := uuid.New()
	skillID := uuid.New()
	session := models.AgentSession{
		ID:             sessionID,
		UserID:         fixture.UserID,
		TaskType:       "card",
		Strategy:       docCreationAgentSkillSlug,
		Input:          "{}",
		Status:         models.AgentStatusSuccess,
		Result:         "# Agent result",
		StepCount:      2,
		SkillID:        &skillID,
		OutputFormat:   models.SkillOutputReport,
		OutputLanguage: "zh",
	}
	step1 := models.AgentStep{
		ID:         uuid.New(),
		SessionID:  sessionID,
		StepNumber: 1,
		StepType:   "reason",
		Reasoning:  "读取计划",
		Status:     "success",
	}
	step2 := models.AgentStep{
		ID:         uuid.New(),
		SessionID:  sessionID,
		StepNumber: 2,
		StepType:   "act",
		ToolName:   "doc_write",
		ToolOutput: "proposal ready",
		Status:     "success",
	}
	for _, record := range []any{&session, &step2, &step1} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create trace fixture %T: %v", record, err)
		}
	}
	if err := db.Model(&models.DocumentChangeProposal{}).
		Where("id = ?", fixture.ProposalID).
		Update("session_id", sessionID).Error; err != nil {
		t.Fatalf("attach session_id: %v", err)
	}

	proposal, gotSession, steps, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if proposal.ID != fixture.ProposalID {
		t.Fatalf("proposal id = %s, want %s", proposal.ID, fixture.ProposalID)
	}
	if gotSession == nil || gotSession.ID != sessionID {
		t.Fatalf("session = %v, want %s", gotSession, sessionID)
	}
	if len(steps) != 2 {
		t.Fatalf("steps len = %d, want 2", len(steps))
	}
	if steps[0].StepNumber != 1 || steps[1].StepNumber != 2 {
		t.Fatalf("steps order = [%d %d], want [1 2]", steps[0].StepNumber, steps[1].StepNumber)
	}
	if len(events) != 3 {
		t.Fatalf("events len = %d, want 3", len(events))
	}
	if events[0].EventType != "proposal_created" || events[0].Namespace != "doc" {
		t.Fatalf("root event = %+v, want proposal_created/doc", events[0])
	}
	if events[1].EventType != "agent_reason" || events[2].EventType != "tool_called" {
		t.Fatalf("step event types = [%s %s], want [agent_reason tool_called]", events[1].EventType, events[2].EventType)
	}
	if len(edges) != 2 {
		t.Fatalf("edges len = %d, want 2", len(edges))
	}
	if edges[0].SourceEventID != events[0].ID || edges[0].TargetEventID != events[1].ID {
		t.Fatalf("first edge = %+v, want root -> first step", edges[0])
	}
}

func TestGetProposalTraceWithoutSessionReturnsEmptySteps(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	_, session, steps, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if session != nil {
		t.Fatalf("session = %v, want nil", session)
	}
	if len(steps) != 0 {
		t.Fatalf("steps len = %d, want 0", len(steps))
	}
	if len(events) != 1 || events[0].EventType != "proposal_created" {
		t.Fatalf("events = %+v, want one proposal_created event", events)
	}
	if len(edges) != 0 {
		t.Fatalf("edges len = %d, want 0", len(edges))
	}
}

func TestGetProposalTraceReturnsPersistedGraphEvents(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	eventID := uuid.New()
	event := models.AgentTraceEvent{
		ID:           eventID,
		UserID:       fixture.UserID,
		ProposalID:   &fixture.ProposalID,
		DocumentID:   &fixture.DocumentID,
		SequenceNo:   7,
		EventType:    "proposal_created",
		Namespace:    "doc",
		Name:         "persisted_event",
		Status:       "success",
		InputJSON:    "{}",
		OutputJSON:   "{}",
		EvidenceRefs: "[]",
		MetadataJSON: `{"synthetic":false}`,
	}
	if err := db.Create(&event).Error; err != nil {
		t.Fatalf("create trace event: %v", err)
	}

	_, _, _, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if len(events) != 1 || events[0].ID != eventID || events[0].Name != "persisted_event" {
		t.Fatalf("events = %+v, want persisted event %s", events, eventID)
	}
	if len(edges) != 0 {
		t.Fatalf("edges len = %d, want 0", len(edges))
	}
}

func TestPublishDraftToSpaceUsesRevisionProvenance(t *testing.T) {
	db := newDocCreationTestDB(t)
	projectID := uuid.New()
	spaceItem := &models.ProjectSpaceItem{
		ID:         uuid.New(),
		ProjectID:  projectID,
		Path:       "docs/published.md",
		Name:       "published.md",
		ItemType:   models.SpaceItemTypeFile,
		FileKind:   models.SpaceFileKindMarkdown,
		SourceKind: models.SpaceSourceGenerated,
	}
	spaceRevision := &models.ProjectSpaceRevision{
		ID:        uuid.New(),
		ItemID:    spaceItem.ID,
		ProjectID: projectID,
		VersionNo: 1,
	}
	publisher := &fakeSpacePublisher{item: spaceItem, revision: spaceRevision}
	svc := NewService(db).WithSpacePublisher(publisher)
	fixture := seedDocCreationProposalFixture(t, db, "# Published\n\nBody", "{}", "# Preview")
	sessionID := uuid.New()
	if err := db.Model(&models.DocumentChangeProposal{}).
		Where("id = ?", fixture.ProposalID).
		Update("session_id", sessionID).Error; err != nil {
		t.Fatalf("attach proposal session: %v", err)
	}
	if err := db.Model(&models.DocumentRevision{}).
		Where("id = ?", fixture.BaseRevisionID).
		Updates(map[string]any{
			"proposal_id": fixture.ProposalID,
			"session_id":  sessionID,
		}).Error; err != nil {
		t.Fatalf("attach revision provenance: %v", err)
	}

	req := PublishDraftRequest{
		ProjectID:  projectID.String(),
		Path:       "docs/published.md",
		RevisionID: stringPtr(fixture.BaseRevisionID.String()),
		ProposalID: stringPtr(fixture.ProposalID.String()),
		Visibility: models.SpaceVisibilityProject,
		Overwrite:  true,
	}
	_, revision, item, _, err := svc.PublishDraftToSpace(context.Background(), fixture.UserID, fixture.DocumentID, req)
	if err != nil {
		t.Fatalf("PublishDraftToSpace: %v", err)
	}
	if revision.ID != fixture.BaseRevisionID {
		t.Fatalf("revision id = %s, want %s", revision.ID, fixture.BaseRevisionID)
	}
	if item.ID != spaceItem.ID {
		t.Fatalf("space item id = %s, want %s", item.ID, spaceItem.ID)
	}
	if publisher.projectID != projectID {
		t.Fatalf("project id = %s, want %s", publisher.projectID, projectID)
	}
	if publisher.req.Content != "# Published\n\nBody" {
		t.Fatalf("published content = %q", publisher.req.Content)
	}
	if publisher.req.SourceSessionID == nil || *publisher.req.SourceSessionID != sessionID {
		t.Fatalf("source session = %v, want %s", publisher.req.SourceSessionID, sessionID)
	}
	if publisher.req.Metadata["document_id"] != fixture.DocumentID.String() {
		t.Fatalf("metadata document_id = %v, want %s", publisher.req.Metadata["document_id"], fixture.DocumentID)
	}
	if publisher.req.Metadata["document_revision_id"] != fixture.BaseRevisionID.String() {
		t.Fatalf("metadata document_revision_id = %v, want %s", publisher.req.Metadata["document_revision_id"], fixture.BaseRevisionID)
	}
	if publisher.req.Metadata["proposal_id"] != fixture.ProposalID.String() {
		t.Fatalf("metadata proposal_id = %v, want %s", publisher.req.Metadata["proposal_id"], fixture.ProposalID)
	}
	if publisher.req.Metadata["agent_session_id"] != sessionID.String() {
		t.Fatalf("metadata agent_session_id = %v, want %s", publisher.req.Metadata["agent_session_id"], sessionID)
	}
}

func TestPublishDraftToSpaceRequiresPublisher(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# Published", "{}", "# Preview")

	_, _, _, _, err := svc.PublishDraftToSpace(context.Background(), fixture.UserID, fixture.DocumentID, PublishDraftRequest{
		ProjectID: uuid.NewString(),
	})
	if !errors.Is(err, ErrSpacePublishUnavailable) {
		t.Fatalf("PublishDraftToSpace error = %v, want ErrSpacePublishUnavailable", err)
	}
}

func TestApplyProposalFallsBackToPlanSourceProjectIDs(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	projectID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()
	proposalID := uuid.New()
	sessionID := uuid.New()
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
		Slug:               "tech-design",
		Name:               "技术设计",
		Tags:               "[]",
		Visibility:         models.DocumentTemplateVisibilityPublic,
		PublishedVersionID: &templateVersionID,
		Status:             models.DocumentTemplateStatusActive,
	}
	templateVersion := models.DocumentTemplateVersion{
		ID:              templateVersionID,
		TemplateID:      templateID,
		VersionNo:       1,
		BodyMarkdown:    "# {{ title }}",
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
		LatestVersionNo: 1,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collection.ID,
		OwnerID:           userID,
		Visibility:        models.DocumentVisibilityPrivate,
		Title:             "设计文档",
		Tags:              "[]",
		Content:           "{}",
		Markdown:          "# 旧版本",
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
		Goal:                      "生成设计",
		OutputLanguage:            "zh",
		SourceProjectIDs:          mustMarshalStrings([]string{projectID.String()}),
		DocumentTemplateVersionID: &templateVersionID,
		ApplyMode:                 models.DocumentApplyModeConfirm,
		WebPolicy:                 models.DocCreationWebPolicyOff,
		OperationIntent:           "create",
		PlanJSON: mustMarshalMap(map[string]any{
			"diagram_set_ids": []string{diagramSetID.String()},
		}),
	}
	proposal := models.DocumentChangeProposal{
		ID:              proposalID,
		DocumentID:      docID,
		BaseRevisionID:  &baseRevisionID,
		SessionID:       &sessionID,
		PlanID:          &planID,
		Status:          models.DocumentProposalStatusPending,
		OperationType:   models.DocumentProposalOpReplaceDocument,
		PatchJSON:       "{}",
		PreviewMarkdown: "# 新版本",
		Summary:         "生成设计",
		EvidenceRefs:    "[]",
		CreatedBy:       userID,
	}

	for _, record := range []any{&project, &collection, &template, &templateVersion, &diagramSet, &doc, &baseRevision, &plan, &proposal} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	appliedProposal, revision, _, err := svc.ApplyProposal(userID, proposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}
	if appliedProposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("proposal status = %s, want applied", appliedProposal.Status)
	}

	got := storedStringArray(revision.SourceProjectIDs)
	if len(got) != 1 || got[0] != projectID.String() {
		t.Fatalf("revision source_project_ids = %v, want [%s]", got, projectID)
	}
	if revision.DocumentTemplateVersionID == nil || *revision.DocumentTemplateVersionID != templateVersionID {
		t.Fatalf("revision document_template_version_id = %v, want %s", revision.DocumentTemplateVersionID, templateVersionID)
	}
	if revision.SessionID == nil || *revision.SessionID != sessionID {
		t.Fatalf("revision session_id = %v, want %s", revision.SessionID, sessionID)
	}
	var diagramUsages []map[string]any
	if err := json.Unmarshal([]byte(revision.DiagramUsages), &diagramUsages); err != nil {
		t.Fatalf("revision diagram_usages invalid JSON: %v", err)
	}
	if len(diagramUsages) != 1 || diagramUsages[0]["diagram_set_id"] != diagramSetID.String() {
		t.Fatalf("revision diagram_usages = %v, want diagram_set_id %s", diagramUsages, diagramSetID)
	}
	if diagramUsages[0]["engine"] != "mermaid" || diagramUsages[0]["name"] != "流程图模板" {
		t.Fatalf("revision diagram_usages missing diagram metadata: %v", diagramUsages)
	}
}

func TestSaveProposalDiagramAssetUsesProposalDiagramBlock(t *testing.T) {
	db := newDocCreationTestDB(t)
	preview := "# Proposal\n\n## 图表草案\n\n### 服务调用流程\n\n<!-- workbench-doc-diagram: source-diagram -->\n```mermaid\nflowchart TD\nA-->B\n```\n"
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", preview)
	publisher := &fakeDiagramAssetPublisher{}
	svc := NewService(db).WithDiagramAssetPublisher(publisher)

	proposal, diagram, version, block, err := svc.SaveProposalDiagramAsset(fixture.UserID, fixture.ProposalID, SaveProposalDiagramAssetRequest{
		DiagramIndex: 0,
		Name:         "保存后的流程图",
		Tags:         []string{"architecture"},
	})
	if err != nil {
		t.Fatalf("SaveProposalDiagramAsset: %v", err)
	}
	if proposal.ID != fixture.ProposalID {
		t.Fatalf("proposal id = %s, want %s", proposal.ID, fixture.ProposalID)
	}
	if block.Engine != "mermaid" || !strings.Contains(block.Source, "A-->B") || block.DiagramSetID != "source-diagram" {
		t.Fatalf("unexpected diagram block: %+v", block)
	}
	if publisher.createReq.Name != "保存后的流程图" || publisher.createReq.Engine != "mermaid" || !strings.Contains(publisher.createReq.Source, "A-->B") {
		t.Fatalf("unexpected create request: %+v", publisher.createReq)
	}
	if len(publisher.createReq.Tags) != 3 {
		t.Fatalf("expected default tags plus user tag, got %+v", publisher.createReq.Tags)
	}
	if diagram.SourceKind != models.DiagramSourceAIGenerated || diagram.OwnerID != fixture.UserID {
		t.Fatalf("diagram provenance = source_kind %s owner %v", diagram.SourceKind, diagram.OwnerID)
	}
	if version.TemplateBody != publisher.createReq.Source || publisher.versionReq.TemplateBody != publisher.createReq.Source {
		t.Fatalf("version body not sourced from proposal block")
	}
}

func TestToDiagramSetTagsPreservesDocCreationTags(t *testing.T) {
	tags := toDiagramSetTags([]DiagramAssetTagInput{
		{Tag: "workbench-doc", Weight: 1},
		{Tag: "architecture", Weight: 0.5},
	})

	if len(tags) != 2 {
		t.Fatalf("tags len = %d, want 2", len(tags))
	}
	if tags[0].Tag != "workbench-doc" || tags[0].Weight != 1 {
		t.Fatalf("first tag = %+v", tags[0])
	}
	if tags[1].Tag != "architecture" || tags[1].Weight != 0.5 {
		t.Fatalf("second tag = %+v", tags[1])
	}
}

func TestSaveProposalDiagramAssetRequiresPublisher(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "```mermaid\nflowchart TD\nA-->B\n```")
	svc := NewService(db)

	_, _, _, _, err := svc.SaveProposalDiagramAsset(fixture.UserID, fixture.ProposalID, SaveProposalDiagramAssetRequest{})
	if !errors.Is(err, ErrDiagramAssetUnavailable) {
		t.Fatalf("SaveProposalDiagramAsset err = %v, want ErrDiagramAssetUnavailable", err)
	}
}

func TestCreateAndUsePresetFromPlan(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "生成标准设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeAuto,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "append_section",
		PlanJSON:         `{"ui_mode":"live","trace_level":"visible"}`,
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}

	preset, err := svc.CreatePreset(userID, CreatePresetRequest{
		FromPlanID: stringPtr(plan.ID.String()),
		Name:       "标准设计 preset",
		Tags:       []string{"design"},
	})
	if err != nil {
		t.Fatalf("CreatePreset: %v", err)
	}
	if preset.Goal != plan.Goal || preset.ApplyMode != models.DocumentApplyModeAuto || preset.OperationIntent != "append_section" {
		t.Fatalf("preset did not copy plan fields: %+v", preset)
	}

	presets, total, err := svc.ListPresets(userID)
	if err != nil {
		t.Fatalf("ListPresets: %v", err)
	}
	if total != 1 || presets[0].ID != preset.ID {
		t.Fatalf("ListPresets = total %d presets %+v, want preset %s", total, presets, preset.ID)
	}

	usedPreset, newPlan, err := svc.UsePreset(userID, preset.ID, UsePresetRequest{})
	if err != nil {
		t.Fatalf("UsePreset: %v", err)
	}
	if usedPreset.LastUsedAt == nil {
		t.Fatalf("expected last_used_at to be set")
	}
	if newPlan.ID == plan.ID || newPlan.Goal != plan.Goal || newPlan.Status != models.DocCreationPlanStatusDraft {
		t.Fatalf("unexpected plan from preset: %+v", newPlan)
	}
}

func TestPresetOwnerOnly(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	ownerID := uuid.New()
	otherID := uuid.New()
	preset := models.DocCreationPreset{
		ID:               uuid.New(),
		UserID:           ownerID,
		Name:             "私有 preset",
		Goal:             "生成标准设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
		Tags:             "[]",
	}
	if err := db.Create(&preset).Error; err != nil {
		t.Fatalf("create preset: %v", err)
	}

	presets, total, err := svc.ListPresets(otherID)
	if err != nil {
		t.Fatalf("ListPresets other: %v", err)
	}
	if total != 0 || len(presets) != 0 {
		t.Fatalf("other user saw presets: total=%d presets=%+v", total, presets)
	}
	_, _, err = svc.UsePreset(otherID, preset.ID, UsePresetRequest{})
	if !errors.Is(err, ErrPresetNotFound) {
		t.Fatalf("UsePreset other err = %v, want ErrPresetNotFound", err)
	}
}

func TestCollaboratorReadAndEditRoles(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	viewerID := uuid.New()
	editorID := uuid.New()
	for _, user := range []models.User{
		{ID: viewerID, Email: "viewer@example.test", PasswordHash: "x", DisplayName: "Viewer"},
		{ID: editorID, Email: "editor@example.test", PasswordHash: "x", DisplayName: "Editor"},
	} {
		if err := db.Create(&user).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	svc := NewService(db)

	if _, err := svc.AddCollaborator(fixture.UserID, fixture.DocumentID, UpsertCollaboratorRequest{UserID: viewerID.String(), Role: models.DocumentCollaboratorViewer}); err != nil {
		t.Fatalf("AddCollaborator viewer: %v", err)
	}
	if _, err := svc.AddCollaborator(fixture.UserID, fixture.DocumentID, UpsertCollaboratorRequest{UserID: editorID.String(), Role: models.DocumentCollaboratorEditor}); err != nil {
		t.Fatalf("AddCollaborator editor: %v", err)
	}

	if _, _, err := svc.GetDocument(viewerID, fixture.DocumentID); err != nil {
		t.Fatalf("viewer GetDocument: %v", err)
	}
	_, _, err := svc.UpdateDocument(viewerID, fixture.DocumentID, UpdateDocumentRequest{Markdown: stringPtr("# Viewer edit")})
	if !errors.Is(err, ErrForbidden) {
		t.Fatalf("viewer UpdateDocument err = %v, want ErrForbidden", err)
	}

	_, revision, err := svc.UpdateDocument(editorID, fixture.DocumentID, UpdateDocumentRequest{Markdown: stringPtr("# Editor edit")})
	if err != nil {
		t.Fatalf("editor UpdateDocument: %v", err)
	}
	if revision.CreatedBy != editorID || revision.MarkdownSnapshot != "# Editor edit" {
		t.Fatalf("editor revision = %+v", revision)
	}

	docs, total, err := svc.ListDocuments(editorID)
	if err != nil {
		t.Fatalf("editor ListDocuments: %v", err)
	}
	if total != 1 || docs[0].ID != fixture.DocumentID {
		t.Fatalf("editor ListDocuments total=%d docs=%+v", total, docs)
	}
}

func TestListSourceDocumentsUsesAllReadableCollections(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	otherUserID := uuid.New()
	now := time.Date(2026, 5, 31, 12, 0, 0, 0, time.UTC)

	ownedA := seedSourceDocumentCollection(t, db, userID, "我的文档 A")
	ownedB := seedSourceDocumentCollection(t, db, userID, "我的文档 B")
	otherCollection := seedSourceDocumentCollection(t, db, otherUserID, "他人文档")

	pinned := seedSourceDocument(t, db, userID, ownedA.ID, "置顶源文档", "# 置顶源文档\n\n第一段摘要", []string{"pinned"}, 120, true, false, now.Add(-3*time.Hour))
	newer := seedSourceDocument(t, db, userID, ownedB.ID, "跨集新文档", "# 跨集新文档\n\n正文", []string{"new"}, 80, false, false, now.Add(-1*time.Hour))
	older := seedSourceDocument(t, db, userID, ownedA.ID, "跨集旧文档", "# 跨集旧文档", nil, 40, false, false, now.Add(-2*time.Hour))
	shared := seedSourceDocument(t, db, otherUserID, otherCollection.ID, "协作文档", "# 协作文档", []string{"shared"}, 60, false, false, now.Add(-30*time.Minute))
	seedSourceDocument(t, db, userID, ownedB.ID, "已归档文档", "# 已归档", nil, 10, false, true, now)
	seedSourceDocument(t, db, otherUserID, otherCollection.ID, "不可读文档", "# 不可读", nil, 10, false, false, now)

	if err := db.Create(&models.DocumentCollaborator{
		ID:         uuid.New(),
		DocumentID: shared.ID,
		UserID:     userID,
		Role:       models.DocumentCollaboratorViewer,
	}).Error; err != nil {
		t.Fatalf("create collaborator: %v", err)
	}

	svc := NewService(db)
	docs, total, err := svc.ListSourceDocuments(userID)
	if err != nil {
		t.Fatalf("ListSourceDocuments: %v", err)
	}
	if total != 4 {
		t.Fatalf("total = %d, want 4; docs=%+v", total, docs)
	}

	gotIDs := []string{docs[0].ID, docs[1].ID, docs[2].ID, docs[3].ID}
	wantIDs := []string{pinned.ID.String(), shared.ID.String(), newer.ID.String(), older.ID.String()}
	if !reflect.DeepEqual(gotIDs, wantIDs) {
		t.Fatalf("ids = %v, want %v", gotIDs, wantIDs)
	}
	if docs[0].Summary != "# 置顶源文档" || docs[0].WordCount != 120 {
		t.Fatalf("unexpected first doc metadata: %+v", docs[0])
	}
	if !reflect.DeepEqual(docs[0].Tags, []string{"pinned"}) {
		t.Fatalf("tags = %v, want [pinned]", docs[0].Tags)
	}
}

func seedSourceDocumentCollection(t *testing.T, db *gorm.DB, ownerID uuid.UUID, name string) models.DocumentCollection {
	t.Helper()
	collection := models.DocumentCollection{
		ID:      uuid.New(),
		OwnerID: ownerID,
		Name:    name,
		Slug:    "source-" + uuid.NewString(),
	}
	if err := db.Create(&collection).Error; err != nil {
		t.Fatalf("create source collection: %v", err)
	}
	return collection
}

func seedSourceDocument(t *testing.T, db *gorm.DB, createdBy, collectionID uuid.UUID, title, markdown string, tags []string, wordCount int, pinned, archived bool, updatedAt time.Time) models.Document {
	t.Helper()
	doc := models.Document{
		ID:           uuid.New(),
		CollectionID: collectionID,
		OwnerID:      createdBy,
		Visibility:   models.DocumentVisibilityPrivate,
		Title:        title,
		Tags:         normalizeTags(tags),
		Content:      "{}",
		Markdown:     markdown,
		Attachments:  "{}",
		WordCount:    wordCount,
		IsPinned:     pinned,
		IsArchived:   archived,
		CreatedBy:    createdBy,
		CreatedAt:    updatedAt.Add(-time.Hour),
		UpdatedAt:    updatedAt,
	}
	if err := db.Create(&doc).Error; err != nil {
		t.Fatalf("create source document: %v", err)
	}
	return doc
}

func TestCollaboratorManagementOwnerOnly(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	editorID := uuid.New()
	otherID := uuid.New()
	for _, user := range []models.User{
		{ID: editorID, Email: "editor2@example.test", PasswordHash: "x", DisplayName: "Editor"},
		{ID: otherID, Email: "other@example.test", PasswordHash: "x", DisplayName: "Other"},
	} {
		if err := db.Create(&user).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	svc := NewService(db)
	if _, err := svc.AddCollaborator(fixture.UserID, fixture.DocumentID, UpsertCollaboratorRequest{UserID: editorID.String(), Role: models.DocumentCollaboratorEditor}); err != nil {
		t.Fatalf("AddCollaborator: %v", err)
	}
	_, err := svc.AddCollaborator(editorID, fixture.DocumentID, UpsertCollaboratorRequest{UserID: otherID.String(), Role: models.DocumentCollaboratorViewer})
	if !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("editor AddCollaborator err = %v, want ErrDocumentNotFound", err)
	}
	if err := svc.RemoveCollaborator(fixture.UserID, fixture.DocumentID, editorID); err != nil {
		t.Fatalf("owner RemoveCollaborator: %v", err)
	}
	if _, _, err := svc.GetDocument(editorID, fixture.DocumentID); !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("removed editor GetDocument err = %v, want ErrDocumentNotFound", err)
	}
}

func TestSameUUIDPointer(t *testing.T) {
	left := uuid.New()
	right := left
	other := uuid.New()

	if !sameUUIDPointer(nil, nil) {
		t.Fatal("nil pointers should match")
	}
	if !sameUUIDPointer(&left, &right) {
		t.Fatal("same UUID values should match")
	}
	if sameUUIDPointer(&left, &other) {
		t.Fatal("different UUID values should not match")
	}
	if sameUUIDPointer(&left, nil) {
		t.Fatal("one nil pointer should not match")
	}
}

func newDocCreationTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("doccreation_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE users (
			id text primary key,
			email text,
			password_hash text,
			display_name text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE projects (
			id text primary key,
			owner_id text not null,
			name text not null,
			description text,
			visibility text not null,
			source_type text not null,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text not null,
			slug text not null,
			icon text,
			description text,
			sort_order integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_templates (
			id text primary key,
			slug text not null,
			name text not null,
			description text,
			category text,
			tags text not null,
			visibility text not null,
			owner_id text,
			scope_project_id text,
			default_version_id text,
			published_version_id text,
			forked_from_id text,
			status text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null,
			schema_version integer not null default 0,
			paradigm_json text not null default '{}',
			variables_schema text not null,
			diagram_slots text not null,
			sample_context text not null,
			status text not null,
			created_by text,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			visibility text not null default 'private',
			summary text,
			slug text,
			status text not null,
			owner_id text,
			category_id text,
			latest_version_no integer not null,
			published_version_id text,
			forked_from_id text,
			bound_diagram_template_version_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			owner_id text not null,
			visibility text not null,
			parent_id text,
			title text not null,
			icon text,
			tags text not null,
			content text not null,
			markdown text,
			framework text,
			attachments text not null,
			bound_template_version_id text,
			current_revision_id text,
			published_revision_id text,
			forked_from_id text,
			forked_from_version_id text,
			source_space_item_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_by text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_revisions (
			id text primary key,
			document_id text not null,
			parent_revision_id text,
			markdown_snapshot text,
			content_snapshot text not null,
			patch_json text not null,
			session_id text,
			proposal_id text,
			document_template_version_id text,
			source_project_ids text not null,
			diagram_usages text not null,
			change_kind text not null,
			apply_mode text not null,
			summary text,
			created_by text not null,
			created_at datetime
		)`,
		`CREATE TABLE doc_creation_plans (
			id text primary key,
			user_id text not null,
			target_document_id text,
			status text not null,
			goal text not null,
			output_language text not null,
			source_project_ids text not null,
			document_template_version_id text,
			apply_mode text not null,
			web_policy text not null,
			operation_intent text not null,
			plan_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_creation_presets (
			id text primary key,
			user_id text not null,
			name text not null,
			description text,
			goal text not null,
			output_language text not null,
			source_project_ids text not null,
			document_template_version_id text,
			apply_mode text not null,
			web_policy text not null,
			operation_intent text not null,
			plan_json text not null,
			tags text not null,
			last_used_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_web_search_runs (
			id text primary key,
			user_id text not null,
			plan_id text not null,
			dlp_scan_run_id text,
			provider text not null,
			query text not null,
			redacted_query text not null,
			status text not null,
			results_count integer not null,
			snapshots_count integer not null,
			error_message text,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_web_snapshots (
			id text primary key,
			user_id text not null,
			plan_id text not null,
			search_run_id text,
			url text not null,
			final_url text,
			title text,
			snippet text,
			status text not null,
			http_status integer not null,
			content_type text,
			content_sha256 text,
			excerpt text,
			snapshot_text text,
			error_message text,
			fetched_at datetime,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_collaborators (
			id text primary key,
			document_id text not null,
			user_id text not null,
			role text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_comment_threads (
			id text primary key,
			document_id text not null,
			revision_id text,
			anchor_type text not null,
			anchor_json text not null,
			status text not null,
			created_by text not null,
			resolved_by text,
			resolved_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_comments (
			id text primary key,
			thread_id text not null,
			document_id text not null,
			parent_comment_id text,
			body text not null,
			created_by text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_sessions (
			id text primary key,
			project_id text,
			user_id text not null,
			task_type text not null,
			strategy text,
			input text,
			status text not null,
			result text,
			error_msg text,
			step_count integer,
			total_duration_ms integer,
			total_tool_calls integer,
			total_tool_errors integer,
			total_prompt_tokens integer,
			total_completion_tokens integer,
			parent_session_id text,
			relay_chain_id text,
			relay_sequence integer,
			progress_summary text,
			skill_id text,
			artifact_id text,
			output_format text,
			source_job_id text,
			output_language text,
			created_at datetime,
			completed_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_steps (
			id text primary key,
			session_id text not null,
			step_number integer not null,
			step_type text not null,
			tool_name text,
			tool_input text,
			tool_output text,
			reasoning text,
			duration_ms integer,
			prompt_tokens integer,
			completion_tokens integer,
			status text,
			created_at datetime
		)`,
		`CREATE TABLE agent_trace_events (
			id text primary key,
			session_id text,
			user_id text not null,
			proposal_id text,
			document_id text,
			plan_id text,
			sequence_no integer not null,
			event_type text not null,
			namespace text not null,
			name text not null,
			status text not null,
			tool_name text,
			input_json text not null,
			output_json text not null,
			evidence_refs text not null,
			metadata_json text not null,
			started_at datetime,
			completed_at datetime,
			duration_ms integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_trace_edges (
			id text primary key,
			session_id text,
			user_id text not null,
			proposal_id text,
			source_event_id text not null,
			target_event_id text not null,
			edge_type text not null,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE dlp_scan_runs (
			id text primary key,
			user_id text not null,
			document_id text,
			revision_id text,
			proposal_id text,
			plan_id text,
			scope text not null,
			mode text not null,
			status text not null,
			input_hash text not null,
			redacted_hash text,
			findings_count integer not null,
			high_count integer not null,
			medium_count integer not null,
			low_count integer not null,
			policy_json text not null,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE dlp_findings (
			id text primary key,
			scan_run_id text not null,
			user_id text not null,
			finding_type text not null,
			detector text not null,
			severity text not null,
			label text not null,
			start_offset integer not null,
			end_offset integer not null,
			line_number integer not null,
			replacement text not null,
			redacted_preview text,
			evidence_hash text not null,
			metadata_json text not null,
			created_at datetime
		)`,
		`CREATE TABLE document_change_proposals (
			id text primary key,
			document_id text not null,
			base_revision_id text,
			session_id text,
			plan_id text,
			status text not null,
			operation_type text not null,
			patch_json text not null,
			preview_markdown text,
			summary text,
			evidence_refs text not null,
			created_by text not null,
			applied_revision_id text,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}
