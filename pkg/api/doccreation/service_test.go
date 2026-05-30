package doccreation

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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
	diagramSetID := uuid.NewString()

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, template, []string{diagramSetID})

	for _, fragment := range []string{
		"# 跨项目设计",
		"## 背景与目标",
		"生成跨项目设计文档",
		"已选 1 个图表模板",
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
		ID:         uuid.New(),
		OwnerID:    userID,
		Name:       "创作草稿",
		Slug:       CreationDraftsCollectionSlug,
		Visibility: "private",
	}
	template := models.DocumentTemplate{
		ID:         templateID,
		Slug:       "tech-design",
		Name:       "技术设计",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilitySystem,
		Status:     models.DocumentTemplateStatusActive,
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
		Status:          "active",
		LatestVersionNo: 1,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collection.ID,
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
	var diagramUsages []map[string]string
	if err := json.Unmarshal([]byte(revision.DiagramUsages), &diagramUsages); err != nil {
		t.Fatalf("revision diagram_usages invalid JSON: %v", err)
	}
	if len(diagramUsages) != 1 || diagramUsages[0]["diagram_set_id"] != diagramSetID.String() {
		t.Fatalf("revision diagram_usages = %v, want diagram_set_id %s", diagramUsages, diagramSetID)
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
	for _, stmt := range []string{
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
			visibility text not null,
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
			status text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null,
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
			summary text,
			slug text,
			status text not null,
			owner_id text,
			category_id text,
			latest_version_no integer not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			parent_id text,
			title text not null,
			icon text,
			tags text not null,
			content text not null,
			markdown text,
			framework text,
			attachments text not null,
			current_revision_id text,
			forked_from_document_id text,
			forked_from_revision_id text,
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
