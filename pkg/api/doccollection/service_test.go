package doccollection

import (
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestDeleteCollectionRejectsCreationDrafts(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, userID, models.CreationDraftsCollectionSlug)
	insertDocCollectionTestDocument(t, db, documentID, collectionID, userID)

	err := svc.DeleteCollection(collectionID, userID)
	if !errors.Is(err, ErrProtectedCollection) {
		t.Fatalf("DeleteCollection error = %v, want ErrProtectedCollection", err)
	}

	if got := countDocCollectionTestRows(t, db, "document_collections"); got != 1 {
		t.Fatalf("document_collections count = %d, want 1", got)
	}
	if got := countDocCollectionTestRows(t, db, "documents"); got != 1 {
		t.Fatalf("documents count = %d, want 1", got)
	}
}

func TestDeleteCollectionDeletesOrdinaryCollection(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, userID, "ordinary")
	insertDocCollectionTestDocument(t, db, documentID, collectionID, userID)

	if err := svc.DeleteCollection(collectionID, userID); err != nil {
		t.Fatalf("DeleteCollection ordinary collection: %v", err)
	}

	if got := countDocCollectionTestRows(t, db, "document_collections"); got != 0 {
		t.Fatalf("document_collections count = %d, want 0", got)
	}
	if got := countDocCollectionTestRows(t, db, "documents"); got != 0 {
		t.Fatalf("documents count = %d, want 0", got)
	}
}

func newDocCollectionTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}

	stmts := []string{
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text not null,
			slug text not null,
			icon text,
			description text,
			visibility text,
			sort_order integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			created_by text not null,
			title text not null,
			tags text,
			content text,
			markdown text,
			attachments text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test schema: %v", err)
		}
	}
	return db
}

func insertDocCollectionTestCollection(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, slug string) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO document_collections (id, owner_id, name, slug, visibility, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
		id.String(),
		ownerID.String(),
		"test collection",
		slug,
		"private",
		0,
	).Error; err != nil {
		t.Fatalf("insert collection: %v", err)
	}
}

func insertDocCollectionTestDocument(t *testing.T, db *gorm.DB, id, collectionID, userID uuid.UUID) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO documents (id, collection_id, created_by, title, tags, content, markdown, attachments, sort_order, word_count, is_archived, is_pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		collectionID.String(),
		userID.String(),
		"test document",
		"[]",
		"{}",
		"",
		"{}",
		0,
		0,
		false,
		false,
	).Error; err != nil {
		t.Fatalf("insert document: %v", err)
	}
}

func countDocCollectionTestRows(t *testing.T, db *gorm.DB, table string) int64 {
	t.Helper()

	var count int64
	if err := db.Table(table).Count(&count).Error; err != nil {
		t.Fatalf("count %s: %v", table, err)
	}
	return count
}
