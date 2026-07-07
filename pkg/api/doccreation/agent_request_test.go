package doccreation

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

const testAgentParadigmJSON = `{
  "guidance": "用问题驱动方式拆出背景、取舍与可执行结论。",
  "structure_paradigm": {
    "summary": "先界定问题，再拆关键路径，最后给出行动方案。",
    "progression": ["界定问题", "比较取舍", "沉淀行动"],
    "section_roles": [{"title":"问题界定","purpose":"让读者理解为什么现在要读","must_include":["背景"],"avoid":["无关历史"]}]
  },
  "format_rules": {
    "summary": "表达克制，标题直指主题。",
    "tone": ["务实"],
    "heading_style": "短标题",
    "paragraph_style": "短段落",
    "lists_tables": "关键取舍用列表",
    "must": ["保留结论"],
    "avoid": ["空泛口号"]
  },
  "reasoning_pattern": {
    "summary": "从约束出发做因果和取舍推理。",
    "claim_flow": ["提出主张", "给出证据", "说明取舍"],
    "evidence_policy": ["优先使用一手证据"],
    "tradeoff_style": "明确收益和代价",
    "counterargument_handling": "承认限制并给出边界"
  },
  "outline": {"enabled": true, "sections": [{"level":2,"title":"结论","purpose":"先给核心判断","required":true}]},
  "agent_meta": {
    "meta_version": 1,
    "summary": "问题驱动的工程解释范式",
    "applicability": {"use_when": ["需要解释复杂工程决策"], "avoid_when": ["纯情绪化随笔"]},
    "priority": ["reasoning_pattern", "structure_paradigm", "format_rules", "outline"],
    "constraints": {"must": ["先说问题"], "should": ["保留取舍"], "avoid": ["复制源事实"]},
    "style_profile": {"tone": ["务实"], "format": ["短标题"], "evidence": ["一手证据"]}
  }
}`

func TestDocAgentInputInjectsParadigmGuidanceIntoGoal(t *testing.T) {
	template := &templateVersionRecord{
		ID:            uuid.New(),
		TemplateID:    uuid.New(),
		TemplateSlug:  "engineering-explainer",
		TemplateName:  "工程解释范式",
		VersionNo:     2,
		BodyMarkdown:  "# 工程解释范式\n\n## 总纲\n用问题驱动方式拆出背景、取舍与可执行结论。\n\n## Agent 元信息（可选）\n- 适用：需要解释复杂工程决策\n- 必须：先说问题",
		SchemaVersion: paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:  testAgentParadigmJSON,
	}
	req := DocAgentRequest{
		Plan: &models.DocCreationPlan{
			ID:              uuid.New(),
			Goal:            "生成一份模块边界说明",
			OutputLanguage:  "zh",
			ApplyMode:       models.DocumentApplyModeConfirm,
			WebPolicy:       models.DocCreationWebPolicyOff,
			OperationIntent: "rewrite_document",
			PlanJSON:        "{}",
		},
		Document:      &models.Document{Title: "模块边界", Markdown: "# 模块边界\n\n旧内容"},
		OperationType: models.DocumentProposalOpReplaceDocument,
		Template:      template,
	}

	input := docAgentInput(req)
	goal, ok := input["goal"].(string)
	if !ok {
		t.Fatalf("goal type = %T, want string", input["goal"])
	}
	for _, fragment := range []string{
		"【写作范式指导】",
		"# 工程解释范式",
		"需要解释复杂工程决策",
		"先说问题",
		"【创作目标】生成一份模块边界说明",
		"禁止把本指导文字本身写进文档正文",
	} {
		if !strings.Contains(goal, fragment) {
			t.Fatalf("goal missing %q:\n%s", fragment, goal)
		}
	}
	documentTemplate, ok := input["document_template"].(map[string]any)
	if !ok {
		t.Fatalf("document_template type = %T, want map", input["document_template"])
	}
	if documentTemplate["schema_version"] != paradigm.SchemaVersionParadigmDoc {
		t.Fatalf("schema_version = %v, want %d", documentTemplate["schema_version"], paradigm.SchemaVersionParadigmDoc)
	}
	if _, ok := documentTemplate["paradigm"]; !ok {
		t.Fatalf("document_template missing normalized paradigm: %+v", documentTemplate)
	}
}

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

func TestDocAgentInputKeepsReplaceRangePromptWhenTemplateProvided(t *testing.T) {
	template := &templateVersionRecord{
		ID:            uuid.New(),
		TemplateID:    uuid.New(),
		TemplateSlug:  "engineering-explainer",
		TemplateName:  "工程解释范式",
		VersionNo:     2,
		BodyMarkdown:  "# 工程解释范式\n\n## 总纲\n用问题驱动方式拆出背景、取舍与可执行结论。",
		SchemaVersion: paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:  testAgentParadigmJSON,
	}
	req := DocAgentRequest{
		Plan: &models.DocCreationPlan{
			ID:              uuid.New(),
			Goal:            "把这句话改得更具体",
			OutputLanguage:  "zh",
			ApplyMode:       models.DocumentApplyModeConfirm,
			WebPolicy:       models.DocCreationWebPolicyOff,
			OperationIntent: "replace_range",
			PlanJSON: mustMarshalMap(map[string]any{
				"selection_anchor": map[string]any{
					"selected_text": "这句话太空泛。",
					"prefix":        "前文。",
					"suffix":        "后文。",
				},
			}),
		},
		Document: &models.Document{
			ID:       uuid.New(),
			Title:    "局部修改",
			Markdown: "前文。这句话太空泛。后文。",
		},
		OperationType: models.DocumentProposalOpReplaceRange,
		Template:      template,
	}

	input := docAgentInput(req)
	goal, ok := input["goal"].(string)
	if !ok {
		t.Fatalf("goal type = %T, want string", input["goal"])
	}
	for _, fragment := range []string{
		"【选中文本开始】",
		"这句话太空泛。",
		"【选中文本结束】",
		"只输出修改后的这段文字本身",
	} {
		if !strings.Contains(goal, fragment) {
			t.Fatalf("goal missing %q:\n%s", fragment, goal)
		}
	}
	for _, forbidden := range []string{
		"【当前文档开始】",
		"只输出修改后的完整 Markdown 文档",
		"【写作范式指导】",
	} {
		if strings.Contains(goal, forbidden) {
			t.Fatalf("replace_range goal contains forbidden %q:\n%s", forbidden, goal)
		}
	}
	instructions, ok := input["instructions"].([]string)
	if !ok {
		t.Fatalf("instructions type = %T, want []string", input["instructions"])
	}
	if len(instructions) == 0 || !strings.Contains(instructions[0], "只输出【选中文本】修订后的版本本身") {
		t.Fatalf("instructions = %#v, want replace_range instructions", instructions)
	}
	if _, ok := input["document_template"].(map[string]any); !ok {
		t.Fatalf("document_template type = %T, want map", input["document_template"])
	}
}

func TestPrepareDocAgentRequestUsesBoundTemplateWhenPlanHasNoTemplate(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	templateID := uuid.New()
	versionID := uuid.New()

	collection := models.DocumentCollection{
		ID:      collectionID,
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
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
		BoundTemplateVersionID: &versionID,
		CreatedBy:              userID,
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
	version := models.DocumentTemplateVersion{
		ID:              versionID,
		TemplateID:      templateID,
		VersionNo:       1,
		BodyMarkdown:    "# {{ title }}",
		SchemaVersion:   paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:    testAgentParadigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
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
	for _, record := range []any{&collection, &doc, &template, &version, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	req, err := svc.prepareDocAgentRequest(userID, plan.ID)
	if err != nil {
		t.Fatalf("prepareDocAgentRequest: %v", err)
	}
	if req.Template == nil {
		t.Fatal("Template = nil, want bound template version")
	}
	if req.Template.ID != versionID {
		t.Fatalf("Template.ID = %s, want %s", req.Template.ID, versionID)
	}
	if req.Template.SchemaVersion != paradigm.SchemaVersionParadigmDoc || req.Template.ParadigmJSON == "" {
		t.Fatalf("Template paradigm fields not loaded: %+v", req.Template)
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
