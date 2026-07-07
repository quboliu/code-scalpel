package doccreation

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestApplyProposalUsesStructuredAppendSectionPatch(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

func TestAppliedProposalRevisionModeSetsRevisionFields(t *testing.T) {
	confirmed := confirmedProposalRevisionMode().withRevisionMode(models.DocumentRevision{})
	if confirmed.ApplyMode != models.DocumentApplyModeConfirm ||
		confirmed.ChangeKind != models.DocumentRevisionChangeAgentSuggestion {
		t.Fatalf("confirmed revision mode = %s/%s", confirmed.ApplyMode, confirmed.ChangeKind)
	}

	autoApplied := autoAppliedProposalRevisionMode().withRevisionMode(models.DocumentRevision{})
	if autoApplied.ApplyMode != models.DocumentApplyModeAuto ||
		autoApplied.ChangeKind != models.DocumentRevisionChangeAgentAutoApply {
		t.Fatalf("auto revision mode = %s/%s", autoApplied.ApplyMode, autoApplied.ChangeKind)
	}
}

func TestProposalFinalizationPersistsAppliedRevisionState(t *testing.T) {
	db := newDocCreationTestDB(t)
	revisionID := uuid.New()
	userID := uuid.New()
	proposal := models.DocumentChangeProposal{
		ID:              uuid.New(),
		DocumentID:      uuid.New(),
		Status:          models.DocumentProposalStatusPending,
		OperationType:   models.DocumentProposalOpReplaceDocument,
		PatchJSON:       "{}",
		PreviewMarkdown: "# 新版本",
		EvidenceRefs:    "[]",
		CreatedBy:       userID,
	}
	if err := db.Create(&proposal).Error; err != nil {
		t.Fatalf("create proposal: %v", err)
	}

	if err := appliedProposalFinalization(revisionID).applyWithRepo(NewGormRepository(db), &proposal); err != nil {
		t.Fatalf("apply finalization: %v", err)
	}
	if proposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("proposal status = %s, want applied", proposal.Status)
	}
	if proposal.AppliedRevisionID == nil || *proposal.AppliedRevisionID != revisionID {
		t.Fatalf("proposal applied revision = %v, want %s", proposal.AppliedRevisionID, revisionID)
	}

	var stored models.DocumentChangeProposal
	if err := db.First(&stored, "id = ?", proposal.ID).Error; err != nil {
		t.Fatalf("load stored proposal: %v", err)
	}
	if stored.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("stored proposal status = %s, want applied", stored.Status)
	}
	if stored.AppliedRevisionID == nil || *stored.AppliedRevisionID != revisionID {
		t.Fatalf("stored proposal applied revision = %v, want %s", stored.AppliedRevisionID, revisionID)
	}
}

func TestAppliedProposalResultUpdatesGeneratedExecutionResult(t *testing.T) {
	appliedProposal := &models.DocumentChangeProposal{
		ID:     uuid.New(),
		Status: models.DocumentProposalStatusApplied,
	}
	appliedRevision := &models.DocumentRevision{ID: uuid.New()}
	appliedDoc := &models.Document{ID: uuid.New(), CurrentRevisionID: &appliedRevision.ID}
	previousProposal := models.DocumentChangeProposal{
		ID:     uuid.New(),
		Status: models.DocumentProposalStatusPending,
	}
	previousRevision := &models.DocumentRevision{ID: uuid.New()}
	previousDoc := &models.Document{ID: uuid.New(), CurrentRevisionID: &previousRevision.ID}

	result := appliedProposalResult{
		proposal: appliedProposal,
		revision: appliedRevision,
		doc:      appliedDoc,
	}.withGeneratedExecutionResult(generatedProposalExecutionResult{
		proposal:        previousProposal,
		doc:             previousDoc,
		currentRevision: previousRevision,
	})

	if result.proposal.ID != appliedProposal.ID || result.proposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("result proposal = %+v, want applied proposal %s", result.proposal, appliedProposal.ID)
	}
	if result.doc != appliedDoc {
		t.Fatalf("result doc = %p, want %p", result.doc, appliedDoc)
	}
	if result.currentRevision != appliedRevision {
		t.Fatalf("result current revision = %p, want %p", result.currentRevision, appliedRevision)
	}
}

func TestPendingProposalApplicationRejectsStaleBaseRevision(t *testing.T) {
	baseRevisionID := uuid.New()
	currentRevisionID := uuid.New()
	proposal := models.DocumentChangeProposal{
		ID:              uuid.New(),
		BaseRevisionID:  &baseRevisionID,
		Status:          models.DocumentProposalStatusPending,
		PatchJSON:       "{}",
		PreviewMarkdown: "# 新版本",
	}
	doc := models.Document{
		ID:                uuid.New(),
		CurrentRevisionID: &currentRevisionID,
		Markdown:          "# 旧版本",
		Content:           "{}",
	}

	_, err := newPendingProposalApplication(&proposal, &doc)
	if !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("newPendingProposalApplication error = %v, want ErrProposalConflict", err)
	}
}

func TestPendingProposalApplicationRejectsEmptyMarkdown(t *testing.T) {
	revisionID := uuid.New()
	proposal := models.DocumentChangeProposal{
		ID:              uuid.New(),
		BaseRevisionID:  &revisionID,
		Status:          models.DocumentProposalStatusPending,
		PatchJSON:       "{}",
		PreviewMarkdown: "   ",
	}
	doc := models.Document{
		ID:                uuid.New(),
		CurrentRevisionID: &revisionID,
		Markdown:          "# 旧版本",
		Content:           "{}",
	}

	_, err := newPendingProposalApplication(&proposal, &doc)
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("newPendingProposalApplication error = %v, want ErrInvalidRequest", err)
	}
}

func TestPendingProposalApplicationBuildsRevisionSeed(t *testing.T) {
	revisionID := uuid.New()
	sessionID := uuid.New()
	createdBy := uuid.New()
	proposal := models.DocumentChangeProposal{
		ID:              uuid.New(),
		BaseRevisionID:  &revisionID,
		SessionID:       &sessionID,
		Status:          models.DocumentProposalStatusPending,
		PatchJSON:       `{"markdown_patch":{"format":"v1"}}`,
		PreviewMarkdown: "# 新版本",
		Summary:         "生成设计",
	}
	doc := models.Document{
		ID:                uuid.New(),
		CurrentRevisionID: &revisionID,
		Markdown:          "# 旧版本",
		Content:           "{}",
	}
	application, err := newPendingProposalApplication(&proposal, &doc)
	if err != nil {
		t.Fatalf("newPendingProposalApplication: %v", err)
	}

	seed := application.revisionSeed(createdBy)
	if seed.DocumentID != doc.ID {
		t.Fatalf("seed document id = %s, want %s", seed.DocumentID, doc.ID)
	}
	if seed.PatchJSON != proposal.PatchJSON {
		t.Fatalf("seed patch json = %s, want %s", seed.PatchJSON, proposal.PatchJSON)
	}
	if seed.SessionID == nil || *seed.SessionID != sessionID {
		t.Fatalf("seed session id = %v, want %s", seed.SessionID, sessionID)
	}
	if seed.ProposalID == nil || *seed.ProposalID != proposal.ID {
		t.Fatalf("seed proposal id = %v, want %s", seed.ProposalID, proposal.ID)
	}
	if seed.Summary != proposal.Summary {
		t.Fatalf("seed summary = %q, want %q", seed.Summary, proposal.Summary)
	}
	if seed.CreatedBy != createdBy {
		t.Fatalf("seed created by = %s, want %s", seed.CreatedBy, createdBy)
	}
}

func TestAppliedProposalRevisionDraftBuildsRevisionInputAndDocumentUpdates(t *testing.T) {
	revisionID := uuid.New()
	templateVersionID := uuid.New()
	createdBy := uuid.New()
	proposal := models.DocumentChangeProposal{
		ID:              uuid.New(),
		BaseRevisionID:  &revisionID,
		Status:          models.DocumentProposalStatusPending,
		PatchJSON:       "{}",
		PreviewMarkdown: "# 新版本",
		Summary:         "生成设计",
	}
	doc := models.Document{
		ID:                uuid.New(),
		CurrentRevisionID: &revisionID,
		Markdown:          "# 旧版本",
		Content:           `{"blocks":[]}`,
	}
	application, err := newPendingProposalApplication(&proposal, &doc)
	if err != nil {
		t.Fatalf("newPendingProposalApplication: %v", err)
	}

	currentDraft := application.revisionDraft(createdBy).currentRevisionDraft(
		proposalRevisionContext{
			sourceProjectIDs:          []string{"project-a"},
			documentTemplateVersionID: &templateVersionID,
			diagramUsages:             `[{"diagram_set_id":"diagram-a"}]`,
		},
		confirmedProposalRevisionMode(),
	)
	revisionInput := currentDraft.revisionInput()

	if revisionInput.DocumentID != doc.ID {
		t.Fatalf("revision document id = %s, want %s", revisionInput.DocumentID, doc.ID)
	}
	if revisionInput.MarkdownSnapshot != proposal.PreviewMarkdown {
		t.Fatalf("revision markdown = %q, want %q", revisionInput.MarkdownSnapshot, proposal.PreviewMarkdown)
	}
	if revisionInput.ContentSnapshot != doc.Content {
		t.Fatalf("revision content = %q, want %q", revisionInput.ContentSnapshot, doc.Content)
	}
	if revisionInput.ApplyMode != models.DocumentApplyModeConfirm ||
		revisionInput.ChangeKind != models.DocumentRevisionChangeAgentSuggestion {
		t.Fatalf("revision mode = %s/%s, want confirm/agent_suggestion", revisionInput.ApplyMode, revisionInput.ChangeKind)
	}
	if revisionInput.SourceProjectIDs != `["project-a"]` {
		t.Fatalf("revision source project ids = %q, want project context", revisionInput.SourceProjectIDs)
	}
	if revisionInput.DocumentTemplateVersionID == nil || *revisionInput.DocumentTemplateVersionID != templateVersionID {
		t.Fatalf("revision template version = %v, want %s", revisionInput.DocumentTemplateVersionID, templateVersionID)
	}
	if revisionInput.DiagramUsages != `[{"diagram_set_id":"diagram-a"}]` {
		t.Fatalf("revision diagram usages = %q, want diagram context", revisionInput.DiagramUsages)
	}

	updates := currentDraft.updates()
	if updates["markdown"] != proposal.PreviewMarkdown {
		t.Fatalf("document markdown update = %v, want %q", updates["markdown"], proposal.PreviewMarkdown)
	}
	if updates["content"] != doc.Content {
		t.Fatalf("document content update = %v, want %q", updates["content"], doc.Content)
	}
	if updates["word_count"] != computeWordCount(proposal.PreviewMarkdown) {
		t.Fatalf("document word count update = %v, want %d", updates["word_count"], computeWordCount(proposal.PreviewMarkdown))
	}
}

func TestApplyProposalPersistsAppliedRevisionState(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

	appliedProposal, revision, doc, err := svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}

	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != fixture.BaseRevisionID {
		t.Fatalf("revision parent = %v, want %s", revision.ParentRevisionID, fixture.BaseRevisionID)
	}
	if revision.ProposalID == nil || *revision.ProposalID != fixture.ProposalID {
		t.Fatalf("revision proposal id = %v, want %s", revision.ProposalID, fixture.ProposalID)
	}
	if revision.ChangeKind != models.DocumentRevisionChangeAgentSuggestion {
		t.Fatalf("revision change kind = %s, want agent_suggestion", revision.ChangeKind)
	}
	if revision.ApplyMode != models.DocumentApplyModeConfirm {
		t.Fatalf("revision apply mode = %s, want confirm", revision.ApplyMode)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("doc current revision = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}
	if doc.WordCount != computeWordCount(revision.MarkdownSnapshot) {
		t.Fatalf("doc word count = %d, want %d", doc.WordCount, computeWordCount(revision.MarkdownSnapshot))
	}
	if appliedProposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("proposal status = %s, want applied", appliedProposal.Status)
	}
	if appliedProposal.AppliedRevisionID == nil || *appliedProposal.AppliedRevisionID != revision.ID {
		t.Fatalf("proposal applied revision = %v, want %s", appliedProposal.AppliedRevisionID, revision.ID)
	}

	var storedDoc models.Document
	if err := db.First(&storedDoc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load stored document: %v", err)
	}
	if storedDoc.CurrentRevisionID == nil || *storedDoc.CurrentRevisionID != revision.ID {
		t.Fatalf("stored doc current revision = %v, want %s", storedDoc.CurrentRevisionID, revision.ID)
	}
	if storedDoc.Markdown != revision.MarkdownSnapshot {
		t.Fatalf("stored doc markdown = %q, want revision markdown %q", storedDoc.Markdown, revision.MarkdownSnapshot)
	}
	if storedDoc.WordCount != computeWordCount(revision.MarkdownSnapshot) {
		t.Fatalf("stored doc word count = %d, want %d", storedDoc.WordCount, computeWordCount(revision.MarkdownSnapshot))
	}

	var storedProposal models.DocumentChangeProposal
	if err := db.First(&storedProposal, "id = ?", fixture.ProposalID).Error; err != nil {
		t.Fatalf("load stored proposal: %v", err)
	}
	if storedProposal.Status != models.DocumentProposalStatusApplied {
		t.Fatalf("stored proposal status = %s, want applied", storedProposal.Status)
	}
	if storedProposal.AppliedRevisionID == nil || *storedProposal.AppliedRevisionID != revision.ID {
		t.Fatalf("stored proposal applied revision = %v, want %s", storedProposal.AppliedRevisionID, revision.ID)
	}
}

func TestApplyProposalMarksStructuredReplaceSectionConflict(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

func TestApplyProposalMarksBaseRevisionConflictAfterTransactionRollback(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

	_, editedRevision, err := svc.UpdateDocument(fixture.UserID, fixture.DocumentID, UpdateDocumentRequest{Markdown: stringPtr("# 已被编辑")})
	if err != nil {
		t.Fatalf("UpdateDocument: %v", err)
	}

	_, _, _, err = svc.ApplyProposal(fixture.UserID, fixture.ProposalID)
	if !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("ApplyProposal error = %v, want ErrProposalConflict", err)
	}

	var storedProposal models.DocumentChangeProposal
	if err := db.First(&storedProposal, "id = ?", fixture.ProposalID).Error; err != nil {
		t.Fatalf("load proposal: %v", err)
	}
	if storedProposal.Status != models.DocumentProposalStatusConflicted {
		t.Fatalf("proposal status = %s, want conflicted", storedProposal.Status)
	}
	var revisionCount int64
	if err := db.Model(&models.DocumentRevision{}).Where("proposal_id = ?", fixture.ProposalID).Count(&revisionCount).Error; err != nil {
		t.Fatalf("count revisions: %v", err)
	}
	if revisionCount != 0 {
		t.Fatalf("revision count = %d, want 0", revisionCount)
	}
	var storedDoc models.Document
	if err := db.First(&storedDoc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	if storedDoc.CurrentRevisionID == nil || *storedDoc.CurrentRevisionID != editedRevision.ID {
		t.Fatalf("stored doc current revision = %v, want edited revision %s", storedDoc.CurrentRevisionID, editedRevision.ID)
	}
}

func TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

func TestApplyProposalFallsBackToPlanSourceProjectIDs(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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

func TestApplyProposalPrefersPatchContextOverPlanContext(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	planProjectID := uuid.New()
	patchProjectID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	planID := uuid.New()
	proposalID := uuid.New()
	planTemplateID := uuid.New()
	planTemplateVersionID := uuid.New()
	patchTemplateID := uuid.New()
	patchTemplateVersionID := uuid.New()
	planDiagramSetID := uuid.New()
	patchDiagramSetID := uuid.New()

	planProject := models.Project{
		ID:         planProjectID,
		OwnerID:    userID,
		Name:       "plan-source",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
	}
	patchProject := models.Project{
		ID:         patchProjectID,
		OwnerID:    userID,
		Name:       "patch-source",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
	}
	collection := models.DocumentCollection{
		ID:      uuid.New(),
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	planTemplate := models.DocumentTemplate{
		ID:                 planTemplateID,
		Slug:               "plan-template",
		Name:               "Plan 模板",
		Tags:               "[]",
		Visibility:         models.DocumentTemplateVisibilityPublic,
		PublishedVersionID: &planTemplateVersionID,
		Status:             models.DocumentTemplateStatusActive,
	}
	planTemplateVersion := models.DocumentTemplateVersion{
		ID:              planTemplateVersionID,
		TemplateID:      planTemplateID,
		VersionNo:       1,
		BodyMarkdown:    "# Plan",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
	}
	patchTemplate := models.DocumentTemplate{
		ID:                 patchTemplateID,
		Slug:               "patch-template",
		Name:               "Patch 模板",
		Tags:               "[]",
		Visibility:         models.DocumentTemplateVisibilityPublic,
		PublishedVersionID: &patchTemplateVersionID,
		Status:             models.DocumentTemplateStatusActive,
	}
	patchTemplateVersion := models.DocumentTemplateVersion{
		ID:              patchTemplateVersionID,
		TemplateID:      patchTemplateID,
		VersionNo:       2,
		BodyMarkdown:    "# Patch",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
	}
	planDiagramSet := models.DiagramSet{
		ID:              planDiagramSetID,
		Name:            "Plan 图集",
		Engine:          "mermaid",
		Source:          "flowchart TD\nP-->Q",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		OwnerID:         userID,
		Visibility:      models.VisibilityPublic,
		Status:          "active",
		LatestVersionNo: 1,
	}
	patchDiagramSet := models.DiagramSet{
		ID:              patchDiagramSetID,
		Name:            "Patch 图集",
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
		SourceProjectIDs:          mustMarshalStrings([]string{planProjectID.String()}),
		DocumentTemplateVersionID: &planTemplateVersionID,
		ApplyMode:                 models.DocumentApplyModeConfirm,
		WebPolicy:                 models.DocCreationWebPolicyOff,
		OperationIntent:           "create",
		PlanJSON: mustMarshalMap(map[string]any{
			"diagram_set_ids": []string{planDiagramSetID.String()},
		}),
	}
	patchJSON := mustMarshalMap(map[string]any{
		"source_project_ids":           []string{patchProjectID.String()},
		"document_template_version_id": patchTemplateVersionID.String(),
		"diagram_set_ids":              []string{patchDiagramSetID.String()},
		"markdown_patch": markdownPatchDocument{
			Format: markdownPatchFormatV1,
			Operations: []markdownPatchOperation{{
				Op:       models.DocumentProposalOpAppendSection,
				Heading:  "新增章节",
				Markdown: "## 新增章节\n\n这是结构化追加内容。",
			}},
		},
	})
	proposal := models.DocumentChangeProposal{
		ID:              proposalID,
		DocumentID:      docID,
		BaseRevisionID:  &baseRevisionID,
		PlanID:          &planID,
		Status:          models.DocumentProposalStatusPending,
		OperationType:   models.DocumentProposalOpAppendSection,
		PatchJSON:       patchJSON,
		PreviewMarkdown: "# 错误预览不应被使用",
		Summary:         "生成设计",
		EvidenceRefs:    "[]",
		CreatedBy:       userID,
	}

	for _, record := range []any{
		&planProject, &patchProject, &collection,
		&planTemplate, &planTemplateVersion, &patchTemplate, &patchTemplateVersion,
		&planDiagramSet, &patchDiagramSet,
		&doc, &baseRevision, &plan, &proposal,
	} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	_, revision, _, err := svc.ApplyProposal(userID, proposalID)
	if err != nil {
		t.Fatalf("ApplyProposal: %v", err)
	}

	got := storedStringArray(revision.SourceProjectIDs)
	if len(got) != 1 || got[0] != patchProjectID.String() {
		t.Fatalf("revision source_project_ids = %v, want patch project %s", got, patchProjectID)
	}
	if revision.DocumentTemplateVersionID == nil || *revision.DocumentTemplateVersionID != patchTemplateVersionID {
		t.Fatalf("revision document_template_version_id = %v, want patch template %s", revision.DocumentTemplateVersionID, patchTemplateVersionID)
	}
	var diagramUsages []map[string]any
	if err := json.Unmarshal([]byte(revision.DiagramUsages), &diagramUsages); err != nil {
		t.Fatalf("revision diagram_usages invalid JSON: %v", err)
	}
	if len(diagramUsages) != 1 || diagramUsages[0]["diagram_set_id"] != patchDiagramSetID.String() {
		t.Fatalf("revision diagram_usages = %v, want patch diagram %s", diagramUsages, patchDiagramSetID)
	}
	if diagramUsages[0]["name"] != "Patch 图集" || diagramUsages[0]["latest_version_no"] != float64(2) {
		t.Fatalf("revision diagram_usages missing patch metadata: %v", diagramUsages)
	}
}
