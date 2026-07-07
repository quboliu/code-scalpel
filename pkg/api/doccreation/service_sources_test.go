package doccreation

import (
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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

	svc := NewService(NewGormRepository(db))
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
