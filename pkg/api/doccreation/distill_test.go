package doccreation

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

const validDistilledParadigmJSON = `{
  "guidance": "面向工程读者，用问题驱动方式拆出背景、取舍与可执行结论。",
  "structure_paradigm": {
    "summary": "先界定问题，再拆关键路径，最后给出约束下的行动方案。",
    "progression": ["界定读者与问题", "拆解现状和冲突", "比较方案取舍", "沉淀可执行结论"],
    "section_roles": [{"title":"问题界定","purpose":"让读者理解为什么现在要读","must_include":["背景","目标"],"avoid":["铺陈无关历史"]}]
  },
  "format_rules": {
    "summary": "表达克制，标题直指主题，列表服务于比较和执行。",
    "tone": ["务实", "清晰"],
    "heading_style": "短标题",
    "paragraph_style": "短段落",
    "lists_tables": "关键取舍用列表",
    "must": ["保留结论"],
    "avoid": ["空泛口号"]
  },
  "reasoning_pattern": {
    "summary": "从约束出发做因果和取舍推理。",
    "claim_flow": ["提出主张", "给出证据", "说明取舍", "落到行动"],
    "evidence_policy": ["优先使用源文档中的一手证据"],
    "tradeoff_style": "明确收益和代价",
    "counterargument_handling": "承认限制并给出边界"
  },
  "outline": {"enabled": false, "sections": []},
  "agent_meta": {
    "meta_version": 1,
    "summary": "问题驱动的工程解释范式",
    "applicability": {"use_when": ["需要解释复杂工程决策"], "avoid_when": ["纯情绪化随笔"]},
    "priority": ["reasoning_pattern", "structure_paradigm", "format_rules", "outline"],
    "constraints": {"must": ["先说问题"], "should": ["保留取舍"], "avoid": ["复制源事实"]},
    "style_profile": {"tone": ["务实"], "format": ["短标题"], "evidence": ["一手证据"]}
  }
}`

const validDistilledParadigmMarkdown = `# 工程解释范式

## 总纲
面向工程读者，用问题驱动方式拆出背景、取舍与可执行结论。

## 谋篇布局
先界定问题，再拆关键路径，最后给出约束下的行动方案。

## 格式规范
表达克制，标题直指主题，列表服务于比较和执行。

## 论证范式
从约束出发做因果和取舍推理，明确收益和代价。

## 提纲（可选）
无固定提纲。

## Agent 元信息（可选）
- 适用：需要解释复杂工程决策
- 避免：纯情绪化随笔
- 必须：先说问题，保留取舍，避免复制源事实`

type fakeDistillCompletionProvider struct {
	content   string
	contents  []string
	err       error
	available bool
	requests  []generationruntime.CompletionRequest
}

func (f *fakeDistillCompletionProvider) Name() string { return "fake-distiller" }

func (f *fakeDistillCompletionProvider) Available() bool {
	return f.available
}

func (f *fakeDistillCompletionProvider) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	f.requests = append(f.requests, req)
	if f.err != nil {
		return nil, f.err
	}
	content := f.content
	if len(f.contents) > 0 {
		index := len(f.requests) - 1
		if index >= len(f.contents) {
			index = len(f.contents) - 1
		}
		content = f.contents[index]
	}
	return &generationruntime.CompletionResult{
		Provider: f.Name(),
		Model:    req.Model,
		Content:  content,
	}, nil
}

func TestDistillParadigmCreatesPrivateTemplateWithoutChangingSourceBinding(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceBoundID := uuid.New()
	source := seedDistillSourceDocument(t, db, userID, "源文章 A", sourceBoundID)
	provider := &fakeDistillCompletionProvider{content: validDistilledParadigmMarkdown, available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	result, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		SourceDocumentIDs: []string{source.ID.String()},
		Goal:              "沉淀工程解释文章范式",
		Name:              "工程解释范式",
	})
	if err != nil {
		t.Fatalf("DistillParadigm: %v", err)
	}
	if !result.CreatedTemplate {
		t.Fatalf("CreatedTemplate = false, want true")
	}
	if result.Template.Visibility != models.DocumentTemplateVisibilityPrivate || result.Template.OwnerID == nil || *result.Template.OwnerID != userID {
		t.Fatalf("unexpected template ownership: %+v", result.Template)
	}
	if result.Template.DefaultVersionID == nil || *result.Template.DefaultVersionID != result.Version.ID {
		t.Fatalf("default_version_id = %v, want %s", result.Template.DefaultVersionID, result.Version.ID)
	}
	if result.Version.VersionNo != 1 || result.Version.SchemaVersion != paradigm.SchemaVersionParadigmDoc {
		t.Fatalf("version no/schema = %d/%d", result.Version.VersionNo, result.Version.SchemaVersion)
	}
	if result.Version.BodyMarkdown != validDistilledParadigmMarkdown || result.CandidateMarkdown != validDistilledParadigmMarkdown {
		t.Fatalf("markdown not stored/returned: body=%q candidate=%q", result.Version.BodyMarkdown, result.CandidateMarkdown)
	}
	assertDocumentBindingUnchanged(t, db, source.ID, sourceBoundID)
	assertDocumentRevisionCount(t, db, 0)
	if len(provider.requests) != 1 {
		t.Fatalf("provider calls = %d, want 1", len(provider.requests))
	}
	if provider.requests[0].Model != "deepseek-test" || provider.requests[0].SystemPrompt != docParadigmDistillerPrompt {
		t.Fatalf("unexpected completion request: %+v", provider.requests[0])
	}
	if !strings.Contains(provider.requests[0].UserPrompt, "源文章 A") || !strings.Contains(provider.requests[0].UserPrompt, "结构提取") {
		t.Fatalf("user prompt missing source context:\n%s", provider.requests[0].UserPrompt)
	}
}

func TestDistillParadigmCreatesNextVersionWithoutChangingDefaultOrSourceBinding(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceBoundID := uuid.New()
	source := seedDistillSourceDocument(t, db, userID, "源文章 B", sourceBoundID)
	template, defaultVersion := seedDistillTargetTemplate(t, db, userID)
	provider := &fakeDistillCompletionProvider{content: validDistilledParadigmMarkdown, available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")
	targetID := template.ID.String()

	result, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		SourceDocumentIDs: []string{source.ID.String()},
		TargetTemplateID:  &targetID,
		Goal:              "升级模板范式",
	})
	if err != nil {
		t.Fatalf("DistillParadigm: %v", err)
	}
	if result.CreatedTemplate {
		t.Fatalf("CreatedTemplate = true, want false")
	}
	if result.Template.ID != template.ID || result.Version.TemplateID != template.ID {
		t.Fatalf("unexpected target template: %+v version=%+v", result.Template, result.Version)
	}
	if result.Version.VersionNo != defaultVersion.VersionNo+1 || result.Version.SchemaVersion != paradigm.SchemaVersionParadigmDoc {
		t.Fatalf("version no/schema = %d/%d", result.Version.VersionNo, result.Version.SchemaVersion)
	}
	var refreshed models.DocumentTemplate
	if err := db.First(&refreshed, "id = ?", template.ID).Error; err != nil {
		t.Fatalf("fetch template: %v", err)
	}
	if refreshed.DefaultVersionID == nil || *refreshed.DefaultVersionID != defaultVersion.ID {
		t.Fatalf("default_version_id = %v, want old default %s", refreshed.DefaultVersionID, defaultVersion.ID)
	}
	var versionCount int64
	if err := db.Model(&models.DocumentTemplateVersion{}).Where("template_id = ?", template.ID).Count(&versionCount).Error; err != nil {
		t.Fatalf("count versions: %v", err)
	}
	if versionCount != 2 {
		t.Fatalf("version count = %d, want 2", versionCount)
	}
	assertDocumentBindingUnchanged(t, db, source.ID, sourceBoundID)
	assertDocumentRevisionCount(t, db, 0)
}

func TestDistillParadigmRejectsEmptyMarkdownWithoutCreatingVersion(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceBoundID := uuid.New()
	source := seedDistillSourceDocument(t, db, userID, "源文章 C", sourceBoundID)
	provider := &fakeDistillCompletionProvider{content: "```markdown\n   \n```", available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	_, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		SourceDocumentIDs: []string{source.ID.String()},
		Goal:              "空输出不应落库",
	})
	if !errors.Is(err, ErrParadigmDistillInvalidOutput) {
		t.Fatalf("err = %v, want ErrParadigmDistillInvalidOutput", err)
	}
	var templateCount int64
	if err := db.Model(&models.DocumentTemplate{}).Count(&templateCount).Error; err != nil {
		t.Fatalf("count templates: %v", err)
	}
	if templateCount != 0 {
		t.Fatalf("template count = %d, want 0", templateCount)
	}
	var versionCount int64
	if err := db.Model(&models.DocumentTemplateVersion{}).Count(&versionCount).Error; err != nil {
		t.Fatalf("count versions: %v", err)
	}
	if versionCount != 0 {
		t.Fatalf("version count = %d, want 0", versionCount)
	}
	assertDocumentBindingUnchanged(t, db, source.ID, sourceBoundID)
	assertDocumentRevisionCount(t, db, 0)
}

func TestParadigmTurnDistillsFromSelectedSourcesWithoutWriting(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceBoundID := uuid.New()
	source := seedDistillSourceDocument(t, db, userID, "源文章 Turn A", sourceBoundID)
	provider := &fakeDistillCompletionProvider{content: validDistilledParadigmMarkdown, available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	result, err := svc.ParadigmTurn(context.Background(), userID, ParadigmTurnRequest{
		SourceDocumentIDs: []string{source.ID.String()},
		Message:           "沉淀工程解释文章范式",
	})
	if err != nil {
		t.Fatalf("ParadigmTurn: %v", err)
	}
	if !strings.Contains(result.CandidateMarkdown, "工程解释范式") {
		t.Fatalf("unexpected candidate markdown: %q", result.CandidateMarkdown)
	}
	if len(provider.requests) != 1 {
		t.Fatalf("provider calls = %d, want 1", len(provider.requests))
	}
	if provider.requests[0].SystemPrompt != docParadigmDistillerPrompt {
		t.Fatalf("system prompt = %q, want distiller prompt", provider.requests[0].SystemPrompt)
	}
	if !strings.Contains(provider.requests[0].UserPrompt, "源文章 Turn A") || !strings.Contains(provider.requests[0].UserPrompt, "沉淀工程解释文章范式") {
		t.Fatalf("user prompt missing source or message:\n%s", provider.requests[0].UserPrompt)
	}
	assertTemplateAndVersionCount(t, db, 0, 0)
	assertDocumentBindingUnchanged(t, db, source.ID, sourceBoundID)
	assertDocumentRevisionCount(t, db, 0)
}

func TestParadigmTurnRefinesCurrentParadigm(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	refinedMarkdown := strings.Replace(validDistilledParadigmMarkdown, "面向工程读者，用问题驱动方式拆出背景、取舍与可执行结论。", "面向工程读者，用更克制的语气拆出背景、取舍与可执行结论。", 1)
	provider := &fakeDistillCompletionProvider{content: refinedMarkdown, available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	result, err := svc.ParadigmTurn(context.Background(), userID, ParadigmTurnRequest{
		CurrentMarkdown: validDistilledParadigmMarkdown,
		Message:         "把语气调整得更克制",
	})
	if err != nil {
		t.Fatalf("ParadigmTurn refine: %v", err)
	}
	if !strings.Contains(result.CandidateMarkdown, "更克制") {
		t.Fatalf("candidate markdown = %q, want refined wording", result.CandidateMarkdown)
	}
	if len(provider.requests) != 1 {
		t.Fatalf("provider calls = %d, want 1", len(provider.requests))
	}
	if provider.requests[0].SystemPrompt != docParadigmRefinerPrompt {
		t.Fatalf("system prompt = %q, want refiner prompt", provider.requests[0].SystemPrompt)
	}
	if !strings.Contains(provider.requests[0].UserPrompt, "当前范式 Markdown：") || !strings.Contains(provider.requests[0].UserPrompt, "精修指令：") {
		t.Fatalf("user prompt missing refinement framing:\n%s", provider.requests[0].UserPrompt)
	}
	assertTemplateAndVersionCount(t, db, 0, 0)
	assertDocumentRevisionCount(t, db, 0)
}

func TestParadigmTurnAutoSelectsSourcesThenDistills(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceA := seedDistillSourceDocument(t, db, userID, "源文章 Auto A", uuid.New())
	sourceB := seedDistillSourceDocument(t, db, userID, "源文章 Auto B", uuid.New())
	selectedJSON := `{"selected":[{"id":"` + sourceA.ID.String() + `","reason":"结构和主题相近"},{"id":"` + sourceB.ID.String() + `","reason":"论证方式相近"},{"id":"` + uuid.NewString() + `","reason":"非法 ID 应过滤"}]}`
	provider := &fakeDistillCompletionProvider{contents: []string{selectedJSON, validDistilledParadigmMarkdown}, available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	result, err := svc.ParadigmTurn(context.Background(), userID, ParadigmTurnRequest{
		Message: "帮我从工程解释类文章中选材并蒸馏范式",
		Mode:    "auto",
	})
	if err != nil {
		t.Fatalf("ParadigmTurn auto: %v", err)
	}
	if !strings.Contains(result.CandidateMarkdown, "工程解释范式") {
		t.Fatalf("unexpected candidate markdown: %q", result.CandidateMarkdown)
	}
	if len(result.SelectedSources) != 2 {
		t.Fatalf("selected sources = %+v, want 2 valid sources", result.SelectedSources)
	}
	if result.SelectedSources[0].ID != sourceA.ID.String() || result.SelectedSources[0].Reason != "结构和主题相近" {
		t.Fatalf("first selected source = %+v", result.SelectedSources[0])
	}
	if len(provider.requests) != 2 {
		t.Fatalf("provider calls = %d, want 2", len(provider.requests))
	}
	if provider.requests[0].SystemPrompt != docParadigmAutoSelectPrompt {
		t.Fatalf("first system prompt = %q, want auto-select prompt", provider.requests[0].SystemPrompt)
	}
	if provider.requests[1].SystemPrompt != docParadigmDistillerPrompt {
		t.Fatalf("second system prompt = %q, want distiller prompt", provider.requests[1].SystemPrompt)
	}
	if !strings.Contains(provider.requests[0].UserPrompt, "源文章 Auto A") || !strings.Contains(provider.requests[1].UserPrompt, "源文章 Auto B") {
		t.Fatalf("prompts missing selected document context:\nselect=%s\n\ndistill=%s", provider.requests[0].UserPrompt, provider.requests[1].UserPrompt)
	}
	assertTemplateAndVersionCount(t, db, 0, 0)
	assertDocumentBindingUnchanged(t, db, sourceA.ID, *sourceA.BoundTemplateVersionID)
	assertDocumentBindingUnchanged(t, db, sourceB.ID, *sourceB.BoundTemplateVersionID)
	assertDocumentRevisionCount(t, db, 0)
}

func TestParadigmTurnRejectsEmptyMarkdown(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	sourceBoundID := uuid.New()
	source := seedDistillSourceDocument(t, db, userID, "源文章 Turn Bad JSON", sourceBoundID)
	provider := &fakeDistillCompletionProvider{content: "```markdown\n\n```", available: true}
	svc := NewService(db).WithLLM(provider, "deepseek-test")

	_, err := svc.ParadigmTurn(context.Background(), userID, ParadigmTurnRequest{
		SourceDocumentIDs: []string{source.ID.String()},
		Message:           "空输出不应返回半成品",
	})
	if !errors.Is(err, ErrParadigmDistillInvalidOutput) {
		t.Fatalf("err = %v, want ErrParadigmDistillInvalidOutput", err)
	}
	assertTemplateAndVersionCount(t, db, 0, 0)
	assertDocumentBindingUnchanged(t, db, source.ID, sourceBoundID)
	assertDocumentRevisionCount(t, db, 0)
}

func seedDistillSourceDocument(t *testing.T, db *gorm.DB, userID uuid.UUID, title string, boundVersionID uuid.UUID) models.Document {
	t.Helper()
	collection := models.DocumentCollection{
		ID:         uuid.New(),
		OwnerID:    userID,
		Name:       "文档集",
		Slug:       "distill-" + uuid.NewString(),
		Visibility: "private",
	}
	if err := db.Create(&collection).Error; err != nil {
		t.Fatalf("create collection: %v", err)
	}
	doc := models.Document{
		ID:                     uuid.New(),
		CollectionID:           collection.ID,
		Title:                  title,
		Tags:                   "[]",
		Content:                "{}",
		Markdown:               "# " + title + "\n\n正文用于辅助判断写作方式。",
		Attachments:            `{"structure":"结构提取内容","format":"格式规则内容","reasoning":"推理流内容"}`,
		BoundTemplateVersionID: &boundVersionID,
		CreatedBy:              userID,
	}
	if err := db.Create(&doc).Error; err != nil {
		t.Fatalf("create document: %v", err)
	}
	return doc
}

func seedDistillTargetTemplate(t *testing.T, db *gorm.DB, userID uuid.UUID) (models.DocumentTemplate, models.DocumentTemplateVersion) {
	t.Helper()
	template := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "target-" + uuid.NewString(),
		Name:       "已有范式模板",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    &userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	version := models.DocumentTemplateVersion{
		ID:              uuid.New(),
		TemplateID:      template.ID,
		VersionNo:       1,
		BodyMarkdown:    "# {{ title }}",
		SchemaVersion:   paradigm.SchemaVersionLegacyMarkdown,
		ParadigmJSON:    "{}",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	template.DefaultVersionID = &version.ID
	if err := db.Create(&template).Error; err != nil {
		t.Fatalf("create template: %v", err)
	}
	if err := db.Create(&version).Error; err != nil {
		t.Fatalf("create version: %v", err)
	}
	return template, version
}

func assertTemplateAndVersionCount(t *testing.T, db *gorm.DB, wantTemplates, wantVersions int64) {
	t.Helper()
	var templateCount int64
	if err := db.Model(&models.DocumentTemplate{}).Count(&templateCount).Error; err != nil {
		t.Fatalf("count templates: %v", err)
	}
	if templateCount != wantTemplates {
		t.Fatalf("template count = %d, want %d", templateCount, wantTemplates)
	}
	var versionCount int64
	if err := db.Model(&models.DocumentTemplateVersion{}).Count(&versionCount).Error; err != nil {
		t.Fatalf("count versions: %v", err)
	}
	if versionCount != wantVersions {
		t.Fatalf("version count = %d, want %d", versionCount, wantVersions)
	}
}

func assertDocumentBindingUnchanged(t *testing.T, db *gorm.DB, documentID, want uuid.UUID) {
	t.Helper()
	var doc models.Document
	if err := db.First(&doc, "id = ?", documentID).Error; err != nil {
		t.Fatalf("fetch document: %v", err)
	}
	if doc.BoundTemplateVersionID == nil || *doc.BoundTemplateVersionID != want {
		t.Fatalf("bound_template_version_id = %v, want %s", doc.BoundTemplateVersionID, want)
	}
}

func assertDocumentRevisionCount(t *testing.T, db *gorm.DB, want int64) {
	t.Helper()
	var count int64
	if err := db.Model(&models.DocumentRevision{}).Count(&count).Error; err != nil {
		t.Fatalf("count document revisions: %v", err)
	}
	if count != want {
		t.Fatalf("document revision count = %d, want %d", count, want)
	}
}
