package bootstrap

import (
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestUpsertMarkdownDocSetsDocumentAssetFields(t *testing.T) {
	db := newMarkdownSeedTestDB(t)
	collectionID := uuid.New()
	ownerID := uuid.New()

	if !upsertMarkdownDoc(db, collectionID, ownerID, "样例文档", "📄", `["seed"]`, "# 标题\n\n正文", "# 框架") {
		t.Fatal("upsertMarkdownDoc returned false, want inserted")
	}
	if upsertMarkdownDoc(db, collectionID, ownerID, "样例文档", "📄", `["seed"]`, "# 标题\n\n正文", "# 框架") {
		t.Fatal("upsertMarkdownDoc second run returned true, want idempotent false")
	}

	var docs []models.Document
	if err := db.Find(&docs, "collection_id = ? AND title = ?", collectionID, "样例文档").Error; err != nil {
		t.Fatalf("find seeded doc: %v", err)
	}
	if len(docs) != 1 {
		t.Fatalf("seeded doc count = %d, want 1", len(docs))
	}
	doc := docs[0]
	if doc.OwnerID != ownerID {
		t.Fatalf("owner_id = %s, want %s", doc.OwnerID, ownerID)
	}
	if doc.Visibility != models.DocumentVisibilityPrivate {
		t.Fatalf("visibility = %q, want %q", doc.Visibility, models.DocumentVisibilityPrivate)
	}
	if doc.CreatedBy != ownerID {
		t.Fatalf("created_by = %s, want %s", doc.CreatedBy, ownerID)
	}
}

func newMarkdownSeedTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, _ := db.DB()
	sqlDB.SetMaxOpenConns(1)

	db.Callback().Create().Before("gorm:create").Register("bootstrap_markdown_seed_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})

	for _, stmt := range []string{
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text not null,
			slug text not null,
			icon text,
			description text,
			sort_order integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			owner_id text not null,
			visibility text not null default 'private',
			parent_id text,
			title text not null,
			icon text,
			tags text not null default '[]',
			content text not null default '{}',
			markdown text,
			framework text,
			attachments text not null default '{}',
			bound_template_version_id text,
			current_revision_id text,
			published_revision_id text,
			forked_from_id text,
			forked_from_version_id text,
			source_space_item_id text,
			sort_order integer not null default 0,
			word_count integer not null default 0,
			is_archived boolean not null default false,
			is_pinned boolean not null default false,
			created_by text not null,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test table: %v", err)
		}
	}
	return db
}
