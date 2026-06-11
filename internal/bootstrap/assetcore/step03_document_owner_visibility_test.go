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

// AutoMigrate 先于 assetcore 跑时会按模型 default 把新列预填 'private'，
// 已发布行也不例外（live 首次部署实际踩中）。回填必须无条件按
// published_revision_id 推导，治愈预填值，而不是被防重条件跳过后由
// 断言炸停。本测试固化「治愈」行为。
func TestDocumentOwnerVisibilityMigrationHealsAutoMigratePresetVisibility(t *testing.T) {
	db := newDocumentOwnerVisibilityTestDB(t)
	collectionID := uuid.NewString()
	docID := uuid.NewString()

	mustExecAssetcore(t, db,
		`ALTER TABLE documents ADD COLUMN owner_id text`)
	mustExecAssetcore(t, db,
		`ALTER TABLE documents ADD COLUMN visibility text DEFAULT 'private'`)
	mustExecAssetcore(t, db,
		`INSERT INTO document_collections (id, owner_id, visibility, name, slug) VALUES (?, ?, ?, ?, ?)`,
		collectionID, uuid.NewString(), "private", "docs", "docs")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, created_by, published_revision_id, visibility, title) VALUES (?, ?, ?, ?, ?, ?)`,
		docID, collectionID, uuid.NewString(), uuid.NewString(), documentVisibilityPrivate, "preset-private-but-published")

	if err := migrateDocumentOwnerVisibility(db, false); err != nil {
		t.Fatalf("migrateDocumentOwnerVisibility err = %v, want healed migration to succeed", err)
	}

	var visibility string
	if err := db.Table("documents").Where("id = ?", docID).Pluck("visibility", &visibility).Error; err != nil {
		t.Fatalf("read visibility: %v", err)
	}
	if visibility != documentVisibilityPublic {
		t.Fatalf("visibility = %q, want %q (published row healed to public)", visibility, documentVisibilityPublic)
	}
}

func mustExecAssetcore(t *testing.T, db *gorm.DB, stmt string, args ...any) {
	t.Helper()
	if err := db.Exec(stmt, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", stmt, err)
	}
}
