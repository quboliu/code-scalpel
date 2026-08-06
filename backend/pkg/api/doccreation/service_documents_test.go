package doccreation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCreateDocumentCreatesInitialRevision(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()

	doc, revision, err := svc.CreateDocument(userID, CreateDocumentRequest{
		Title:    "   ",
		Markdown: "# 标题\n\n正文",
	})
	if err != nil {
		t.Fatalf("CreateDocument: %v", err)
	}
	if doc == nil || revision == nil {
		t.Fatalf("CreateDocument returned doc=%v revision=%v", doc, revision)
	}
	if doc.Title != "无标题文档" {
		t.Fatalf("doc title = %q, want default title", doc.Title)
	}
	if doc.Markdown != "# 标题\n\n正文" || doc.Content != "{}" {
		t.Fatalf("doc content markdown=%q content=%q", doc.Markdown, doc.Content)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("current_revision_id = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}
	if revision.DocumentID != doc.ID || revision.MarkdownSnapshot != doc.Markdown || revision.ContentSnapshot != doc.Content {
		t.Fatalf("revision does not mirror initial document: doc=%+v revision=%+v", doc, revision)
	}
	if revision.ChangeKind != models.DocumentRevisionChangeInitial || revision.ApplyMode != models.DocumentApplyModeConfirm {
		t.Fatalf("revision change_kind=%s apply_mode=%s", revision.ChangeKind, revision.ApplyMode)
	}

	var collection models.DocumentCollection
	if err := db.First(&collection, "id = ?", doc.CollectionID).Error; err != nil {
		t.Fatalf("find created collection: %v", err)
	}
	if collection.OwnerID != userID || collection.Slug != CreationDraftsCollectionSlug {
		t.Fatalf("collection owner=%s slug=%q", collection.OwnerID, collection.Slug)
	}
}

func TestUpdateDocumentKeepsParentRevisionSnapshot(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	doc, revision, err := svc.UpdateDocument(fixture.UserID, fixture.DocumentID, UpdateDocumentRequest{Markdown: stringPtr("# 新文档")})
	if err != nil {
		t.Fatalf("UpdateDocument: %v", err)
	}

	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != fixture.BaseRevisionID {
		t.Fatalf("revision parent = %v, want %s", revision.ParentRevisionID, fixture.BaseRevisionID)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("doc current revision = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}

	var storedRevision models.DocumentRevision
	if err := db.First(&storedRevision, "id = ?", revision.ID).Error; err != nil {
		t.Fatalf("load stored revision: %v", err)
	}
	if storedRevision.ParentRevisionID == nil || *storedRevision.ParentRevisionID != fixture.BaseRevisionID {
		t.Fatalf("stored revision parent = %v, want %s", storedRevision.ParentRevisionID, fixture.BaseRevisionID)
	}
}
