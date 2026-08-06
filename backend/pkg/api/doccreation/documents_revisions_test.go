package doccreation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestDocumentRevisionWithDefaultsFillsEmptyFields(t *testing.T) {
	revision := documentRevisionWithDefaults(models.DocumentRevision{
		ChangeKind: models.DocumentRevisionChangeManual,
	})

	if revision.PatchJSON != "{}" {
		t.Fatalf("patch json = %q, want {}", revision.PatchJSON)
	}
	if revision.SourceProjectIDs != "[]" {
		t.Fatalf("source project ids = %q, want []", revision.SourceProjectIDs)
	}
	if revision.DiagramUsages != "[]" {
		t.Fatalf("diagram usages = %q, want []", revision.DiagramUsages)
	}
	if revision.ApplyMode != models.DocumentApplyModeConfirm {
		t.Fatalf("apply mode = %q, want confirm", revision.ApplyMode)
	}
}

func TestDocumentRevisionWithDefaultsKeepsExplicitFields(t *testing.T) {
	revision := documentRevisionWithDefaults(models.DocumentRevision{
		PatchJSON:        `{"source":"proposal"}`,
		SourceProjectIDs: `["project-1"]`,
		DiagramUsages:    `[{"diagram_set_id":"diagram-1"}]`,
		ApplyMode:        models.DocumentApplyModeAuto,
		ChangeKind:       models.DocumentRevisionChangeAgentAutoApply,
	})

	if revision.PatchJSON != `{"source":"proposal"}` {
		t.Fatalf("patch json = %q, want explicit value", revision.PatchJSON)
	}
	if revision.SourceProjectIDs != `["project-1"]` {
		t.Fatalf("source project ids = %q, want explicit value", revision.SourceProjectIDs)
	}
	if revision.DiagramUsages != `[{"diagram_set_id":"diagram-1"}]` {
		t.Fatalf("diagram usages = %q, want explicit value", revision.DiagramUsages)
	}
	if revision.ApplyMode != models.DocumentApplyModeAuto {
		t.Fatalf("apply mode = %q, want auto", revision.ApplyMode)
	}
}

func TestDocumentRevisionBodyWithSnapshotsAndUpdates(t *testing.T) {
	body := documentRevisionBodyWithContent("# 新文档", `{"blocks":[]}`)
	revision := body.withSnapshots(models.DocumentRevision{
		Summary: "body test",
	})
	if revision.MarkdownSnapshot != "# 新文档" || revision.ContentSnapshot != `{"blocks":[]}` {
		t.Fatalf("revision snapshots = %q/%q", revision.MarkdownSnapshot, revision.ContentSnapshot)
	}
	if revision.Summary != "body test" {
		t.Fatalf("summary = %q, want existing field preserved", revision.Summary)
	}

	extra := map[string]any{"title": "标题"}
	updates := body.documentUpdates(extra)
	if updates["title"] != "标题" || updates["markdown"] != "# 新文档" || updates["content"] != `{"blocks":[]}` {
		t.Fatalf("document updates = %+v", updates)
	}
	if updates["word_count"] != computeWordCount("# 新文档") {
		t.Fatalf("word_count = %v, want computed word count", updates["word_count"])
	}
	if _, mutated := extra["markdown"]; mutated {
		t.Fatalf("extra update map was mutated")
	}
}

func TestDocumentRevisionBodyMarkdownOnlyUpdatesDoNotWriteContent(t *testing.T) {
	body := documentRevisionBodyMarkdownOnly("# 脱敏文档", `{"blocks":[]}`)
	revision := body.withSnapshots(models.DocumentRevision{})
	if revision.ContentSnapshot != `{"blocks":[]}` {
		t.Fatalf("content snapshot = %q, want preserved content snapshot", revision.ContentSnapshot)
	}

	updates := body.documentUpdates(nil)
	if updates["markdown"] != "# 脱敏文档" {
		t.Fatalf("markdown update = %v, want redacted markdown", updates["markdown"])
	}
	if _, ok := updates["content"]; ok {
		t.Fatalf("markdown-only updates should not include content: %+v", updates)
	}
	if updates["word_count"] != computeWordCount("# 脱敏文档") {
		t.Fatalf("word_count = %v, want computed word count", updates["word_count"])
	}
}

func TestCurrentRevisionDraftFromBodyBuildsRevisionAndDocumentUpdates(t *testing.T) {
	body := documentRevisionBodyWithContent("# 草稿", `{"blocks":[]}`)
	extra := map[string]any{"title": "标题"}

	draft := currentRevisionDraftFromBody(body, models.DocumentRevision{
		Summary: "draft test",
	}, extra)
	revision := draft.revisionInput()
	updates := draft.updates()

	if revision.MarkdownSnapshot != "# 草稿" || revision.ContentSnapshot != `{"blocks":[]}` {
		t.Fatalf("revision snapshots = %q/%q", revision.MarkdownSnapshot, revision.ContentSnapshot)
	}
	if revision.Summary != "draft test" {
		t.Fatalf("revision summary = %q, want seed field preserved", revision.Summary)
	}
	if updates["title"] != "标题" || updates["markdown"] != "# 草稿" || updates["content"] != `{"blocks":[]}` {
		t.Fatalf("document updates = %+v", updates)
	}
	if updates["word_count"] != computeWordCount("# 草稿") {
		t.Fatalf("word_count = %v, want computed word count", updates["word_count"])
	}
	if _, mutated := extra["markdown"]; mutated {
		t.Fatalf("extra update map was mutated")
	}
}

func TestCreateCurrentRevisionWithDBAdvancesCurrentRevision(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	nextMarkdown := "# 新文档"
	revisionBody := documentRevisionBodyWithContent(nextMarkdown, doc.Content)
	draft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
		ChangeKind: models.DocumentRevisionChangeManual,
		Summary:    "helper test",
		CreatedBy:  fixture.UserID,
	}, nil)
	updates := draft.updates()
	revision, err := svc.createCurrentRevisionWithRepo(NewGormRepository(db), &doc, draft)
	if err != nil {
		t.Fatalf("createCurrentRevisionWithRepo: %v", err)
	}

	if revision.DocumentID != doc.ID {
		t.Fatalf("revision document id = %s, want %s", revision.DocumentID, doc.ID)
	}
	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != fixture.BaseRevisionID {
		t.Fatalf("revision parent = %v, want %s", revision.ParentRevisionID, fixture.BaseRevisionID)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("doc current revision = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}
	if _, mutated := updates["current_revision_id"]; mutated {
		t.Fatalf("document updates map was mutated")
	}

	var storedDoc models.Document
	if err := db.First(&storedDoc, "id = ?", doc.ID).Error; err != nil {
		t.Fatalf("load stored document: %v", err)
	}
	if storedDoc.CurrentRevisionID == nil || *storedDoc.CurrentRevisionID != revision.ID {
		t.Fatalf("stored current revision = %v, want %s", storedDoc.CurrentRevisionID, revision.ID)
	}
	if storedDoc.Markdown != nextMarkdown {
		t.Fatalf("stored markdown = %q, want %q", storedDoc.Markdown, nextMarkdown)
	}
}

func TestCreateCurrentRevisionWithDBKeepsExplicitParent(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	explicitParentID := uuid.New()
	revisionBody := documentRevisionBodyWithContent("# 显式 parent", doc.Content)
	draft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
		ParentRevisionID: &explicitParentID,
		ChangeKind:       models.DocumentRevisionChangeManual,
		Summary:          "helper test",
		CreatedBy:        fixture.UserID,
	}, nil)
	revision, err := svc.createCurrentRevisionWithRepo(NewGormRepository(db), &doc, draft)
	if err != nil {
		t.Fatalf("createCurrentRevisionWithRepo: %v", err)
	}

	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != explicitParentID {
		t.Fatalf("revision parent = %v, want explicit %s", revision.ParentRevisionID, explicitParentID)
	}
}
