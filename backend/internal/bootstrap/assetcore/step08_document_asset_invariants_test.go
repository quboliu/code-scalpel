package assetcore

import (
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func newDocumentAssetInvariantTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, _ := db.DB()
	sqlDB.SetMaxOpenConns(1)

	for _, stmt := range []string{
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text,
			slug text
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			owner_id text,
			visibility text,
			created_by text not null,
			published_revision_id text,
			title text
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test schema: %v", err)
		}
	}
	return db
}

func TestDocumentAssetInvariantsRepairLegacyRows(t *testing.T) {
	db := newDocumentAssetInvariantTestDB(t)
	collectionOwnerID := uuid.NewString()
	creatorID := uuid.NewString()
	collectionID := uuid.NewString()
	zeroOwnerDocID := uuid.NewString()
	invalidVisibilityDocID := uuid.NewString()
	publicWithoutRevisionDocID := uuid.NewString()
	publishedDocID := uuid.NewString()

	mustExecAssetcore(t, db,
		`INSERT INTO document_collections (id, owner_id, name, slug) VALUES (?, ?, ?, ?)`,
		collectionID, collectionOwnerID, "docs", "docs")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, published_revision_id, title)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		zeroOwnerDocID, collectionID, zeroUUIDLiteral, "", creatorID, nil, "zero owner")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, published_revision_id, title)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		invalidVisibilityDocID, uuid.NewString(), nil, "system", creatorID, nil, "invalid visibility")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, published_revision_id, title)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		publicWithoutRevisionDocID, collectionID, collectionOwnerID, documentVisibilityPublic, creatorID, nil, "bad public")
	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, published_revision_id, title)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		publishedDocID, collectionID, collectionOwnerID, "legacy", creatorID, uuid.NewString(), "published")

	for i := 0; i < 2; i++ {
		if err := migrateDocumentAssetInvariants(db, false); err != nil {
			t.Fatalf("run %d migrateDocumentAssetInvariants: %v", i, err)
		}
	}

	type row struct {
		ID         string
		OwnerID    string
		Visibility string
	}
	var rows []row
	if err := db.Table("documents").Select("id, owner_id, visibility").Scan(&rows).Error; err != nil {
		t.Fatalf("select documents: %v", err)
	}
	byID := map[string]row{}
	for _, row := range rows {
		byID[row.ID] = row
	}

	if got := byID[zeroOwnerDocID]; got.OwnerID != collectionOwnerID || got.Visibility != documentVisibilityPrivate {
		t.Fatalf("zero owner doc = %+v, want owner=%s visibility=private", got, collectionOwnerID)
	}
	if got := byID[invalidVisibilityDocID]; got.OwnerID != creatorID || got.Visibility != documentVisibilityPrivate {
		t.Fatalf("invalid visibility doc = %+v, want owner=%s visibility=private", got, creatorID)
	}
	if got := byID[publicWithoutRevisionDocID]; got.Visibility != documentVisibilityPrivate {
		t.Fatalf("public without revision visibility = %q, want private", got.Visibility)
	}
	if got := byID[publishedDocID]; got.Visibility != documentVisibilityPublic {
		t.Fatalf("published doc visibility = %q, want public", got.Visibility)
	}
}

func TestDocumentAssetInvariantsFailClosedWhenOwnerCannotBeRepaired(t *testing.T) {
	db := newDocumentAssetInvariantTestDB(t)

	mustExecAssetcore(t, db,
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, published_revision_id, title)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), uuid.NewString(), zeroUUIDLiteral, documentVisibilityPrivate, zeroUUIDLiteral, nil, "orphan")

	err := migrateDocumentAssetInvariants(db, false)
	if err == nil || !strings.Contains(err.Error(), "missing owner_id") {
		t.Fatalf("migrateDocumentAssetInvariants err = %v, want missing owner_id failure", err)
	}
}

func TestDocumentAssetInvariantPostgresStatementsAreGuarded(t *testing.T) {
	if stmts := documentAssetInvariantStatements("sqlite"); len(stmts) != 0 {
		t.Fatalf("sqlite statements = %d, want 0", len(stmts))
	}

	stmts := documentAssetInvariantStatements("postgres")
	if len(stmts) != 5 {
		t.Fatalf("postgres statements = %d, want 5", len(stmts))
	}
	joined := strings.ToLower(strings.Join(stmts, "\n"))
	for _, want := range []string{
		"alter column owner_id set not null",
		"alter column visibility set not null",
		"ck_documents_owner_id_nonzero",
		"ck_documents_visibility_values",
		"ck_documents_public_requires_revision",
		"pg_constraint",
		"if not exists",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("postgres invariant statements missing %q:\n%s", want, joined)
		}
	}
}
