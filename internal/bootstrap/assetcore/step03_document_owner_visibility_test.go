package assetcore

import (
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func newDocumentOwnerVisibilityTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, _ := db.DB()
	sqlDB.SetMaxOpenConns(1)

	stmts := []string{
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			visibility text,
			name text,
			slug text
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			created_by text not null,
			published_revision_id text,
			title text
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test schema: %v", err)
		}
	}
	return db
}

func TestDocumentOwnerVisibilityMigrationBackfillsAndAsserts(t *testing.T) {
	db := newDocumentOwnerVisibilityTestDB(t)
	ownerID := uuid.NewString()
	creatorID := uuid.NewString()
	fallbackCreatorID := uuid.NewString()
	collectionID := uuid.NewString()
	privateDocID := uuid.NewString()
	publicDocID := uuid.NewString()
	fallbackDocID := uuid.NewString()

	mustExecAssetcore(t, db,
		`INSERT INTO document_collections (id, owner_id, visibility, name, slug) VALUES (?, ?, ?, ?, ?)`,
		collectionID, ownerID, "public", "docs", "docs")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, created_by, published_revision_id, title) VALUES (?, ?, ?, ?, ?)`,
		privateDocID, collectionID, creatorID, nil, "private")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, created_by, published_revision_id, title) VALUES (?, ?, ?, ?, ?)`,
		publicDocID, collectionID, creatorID, uuid.NewString(), "public")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, created_by, published_revision_id, title) VALUES (?, ?, ?, ?, ?)`,
		fallbackDocID, uuid.NewString(), fallbackCreatorID, nil, "fallback")

	for i := 0; i < 2; i++ {
		if err := migrateDocumentOwnerVisibility(db, false); err != nil {
			t.Fatalf("run %d migrateDocumentOwnerVisibility: %v", i, err)
		}
	}

	type row struct {
		ID         string
		OwnerID    string
		Visibility string
	}
	var rows []row
	if err := db.Table("documents").Select("id, owner_id, visibility").Order("id").Scan(&rows).Error; err != nil {
		t.Fatalf("select documents: %v", err)
	}
	byID := map[string]row{}
	for _, row := range rows {
		byID[row.ID] = row
	}

	if got := byID[privateDocID]; got.OwnerID != ownerID || got.Visibility != documentVisibilityPrivate {
		t.Fatalf("private doc = %+v, want owner=%s visibility=private", got, ownerID)
	}
	if got := byID[publicDocID]; got.OwnerID != ownerID || got.Visibility != documentVisibilityPublic {
		t.Fatalf("public doc = %+v, want owner=%s visibility=public", got, ownerID)
	}
	if got := byID[fallbackDocID]; got.OwnerID != fallbackCreatorID || got.Visibility != documentVisibilityPrivate {
		t.Fatalf("fallback doc = %+v, want owner=%s visibility=private", got, fallbackCreatorID)
	}

	var documentRows int64
	if err := db.Table("documents").Count(&documentRows).Error; err != nil {
		t.Fatalf("count documents: %v", err)
	}
	if documentRows != 3 {
		t.Fatalf("documents row count = %d, want 3", documentRows)
	}
	var collectionRows int64
	if err := db.Table("document_collections").Count(&collectionRows).Error; err != nil {
		t.Fatalf("count document_collections: %v", err)
	}
	if collectionRows != 1 {
		t.Fatalf("document_collections row count = %d, want 1", collectionRows)
	}
}

func TestDocumentOwnerVisibilityMigrationFailsClosedOnPublicSetMismatch(t *testing.T) {
	db := newDocumentOwnerVisibilityTestDB(t)
	collectionID := uuid.NewString()

	mustExecAssetcore(t, db,
		`ALTER TABLE documents ADD COLUMN owner_id text`)
	mustExecAssetcore(t, db,
		`ALTER TABLE documents ADD COLUMN visibility text`)
	mustExecAssetcore(t, db,
		`INSERT INTO document_collections (id, owner_id, visibility, name, slug) VALUES (?, ?, ?, ?, ?)`,
		collectionID, uuid.NewString(), "private", "docs", "docs")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, created_by, published_revision_id, owner_id, visibility, title) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), collectionID, uuid.NewString(), uuid.NewString(), uuid.NewString(), documentVisibilityPrivate, "wrong")

	if err := migrateDocumentOwnerVisibility(db, false); err == nil {
		t.Fatal("migrateDocumentOwnerVisibility err = nil, want public set assertion failure")
	}
}

func mustExecAssetcore(t *testing.T, db *gorm.DB, stmt string, args ...any) {
	t.Helper()
	if err := db.Exec(stmt, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", stmt, err)
	}
}
