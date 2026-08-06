package doccreation

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCommentThreadsRespectCommenterPermissions(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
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
	svc := NewService(NewGormRepository(db))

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
	svc := NewService(NewGormRepository(db))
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
