package doccreation

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestRestoreDraftToRevisionKeepsParentRevisionSnapshot(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 初始文档", "{}", "# Preview")

	_, editedRevision, err := svc.UpdateDocument(fixture.UserID, fixture.DocumentID, UpdateDocumentRequest{Markdown: stringPtr("# 编辑后文档")})
	if err != nil {
		t.Fatalf("UpdateDocument: %v", err)
	}

	doc, restoredRevision, err := svc.RestoreDraftToRevision(fixture.UserID, fixture.DocumentID, fixture.BaseRevisionID)
	if err != nil {
		t.Fatalf("RestoreDraftToRevision: %v", err)
	}
	if restoredRevision.ParentRevisionID == nil || *restoredRevision.ParentRevisionID != editedRevision.ID {
		t.Fatalf("restored revision parent = %v, want %s", restoredRevision.ParentRevisionID, editedRevision.ID)
	}
	if restoredRevision.MarkdownSnapshot != "# 初始文档" {
		t.Fatalf("restored markdown = %q, want initial markdown", restoredRevision.MarkdownSnapshot)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != restoredRevision.ID {
		t.Fatalf("doc current revision = %v, want %s", doc.CurrentRevisionID, restoredRevision.ID)
	}

	var storedRevision models.DocumentRevision
	if err := db.First(&storedRevision, "id = ?", restoredRevision.ID).Error; err != nil {
		t.Fatalf("load stored restored revision: %v", err)
	}
	if storedRevision.ParentRevisionID == nil || *storedRevision.ParentRevisionID != editedRevision.ID {
		t.Fatalf("stored restored parent = %v, want %s", storedRevision.ParentRevisionID, editedRevision.ID)
	}
}
