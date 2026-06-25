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

func TestCreateCurrentRevisionWithDBAdvancesCurrentRevision(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	nextMarkdown := "# 新文档"
	updates := map[string]any{
		"markdown":   nextMarkdown,
		"content":    doc.Content,
		"word_count": computeWordCount(nextMarkdown),
	}
	revision, err := svc.createCurrentRevisionWithDB(db, &doc, models.DocumentRevision{
		MarkdownSnapshot: nextMarkdown,
		ContentSnapshot:  doc.Content,
		ChangeKind:       models.DocumentRevisionChangeManual,
		Summary:          "helper test",
		CreatedBy:        fixture.UserID,
	}, updates)
	if err != nil {
		t.Fatalf("createCurrentRevisionWithDB: %v", err)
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
	svc := NewService(db)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	explicitParentID := uuid.New()
	revision, err := svc.createCurrentRevisionWithDB(db, &doc, models.DocumentRevision{
		ParentRevisionID: &explicitParentID,
		MarkdownSnapshot: "# 显式 parent",
		ContentSnapshot:  doc.Content,
		ChangeKind:       models.DocumentRevisionChangeManual,
		Summary:          "helper test",
		CreatedBy:        fixture.UserID,
	}, nil)
	if err != nil {
		t.Fatalf("createCurrentRevisionWithDB: %v", err)
	}

	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != explicitParentID {
		t.Fatalf("revision parent = %v, want explicit %s", revision.ParentRevisionID, explicitParentID)
	}
}
