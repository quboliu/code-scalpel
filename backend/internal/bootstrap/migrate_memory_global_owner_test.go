package bootstrap

import (
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"gorm.io/gorm"
)

func TestCleanupLegacyGlobalMemoryOwnerIdempotent(t *testing.T) {
	db := newMemoryCleanupTestDB(t)
	platformID := uuid.New()
	oldGlobalID := memorycore.OwnerIDFromLegacyString("global")
	if err := db.Exec(
		`INSERT INTO users (id, email, password_hash, display_name) VALUES (?, ?, ?, ?)`,
		platformID.String(), assetcore.PlatformAccountEmail, "x", "platform",
	).Error; err != nil {
		t.Fatalf("insert platform user: %v", err)
	}
	if err := db.Exec(
		`INSERT INTO memories (id, scope, owner_id, kind, title, content, source, meta, last_used_at, use_count) VALUES (?, 'user', ?, 'note', 't', 'c', 'confirmed', '{}', CURRENT_TIMESTAMP, 0)`,
		uuid.NewString(), oldGlobalID.String(),
	).Error; err != nil {
		t.Fatalf("insert legacy memory: %v", err)
	}

	if err := CleanupLegacyGlobalMemoryOwner(db); err != nil {
		t.Fatalf("cleanup first: %v", err)
	}
	assertMemoryOwnerCount(t, db, platformID.String(), 1)
	assertMemoryOwnerCount(t, db, oldGlobalID.String(), 0)

	if err := CleanupLegacyGlobalMemoryOwner(db); err != nil {
		t.Fatalf("cleanup second: %v", err)
	}
	assertMemoryOwnerCount(t, db, platformID.String(), 1)
	assertMemoryOwnerCount(t, db, oldGlobalID.String(), 0)
}

func newMemoryCleanupTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	stmts := []string{
		`CREATE TABLE users (
			id TEXT PRIMARY KEY,
			email TEXT NOT NULL,
			password_hash TEXT NOT NULL,
			display_name TEXT NOT NULL,
			is_system boolean not null default false,
			is_admin boolean not null default false,
			deleted_at DATETIME
		)`,
		`CREATE TABLE memories (
			id TEXT PRIMARY KEY,
			scope TEXT NOT NULL,
			owner_id TEXT NOT NULL,
			kind TEXT NOT NULL,
			title TEXT NOT NULL,
			content TEXT NOT NULL,
			source TEXT NOT NULL,
			meta TEXT NOT NULL DEFAULT '{}',
			last_used_at DATETIME NOT NULL,
			use_count INTEGER NOT NULL DEFAULT 0
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("exec %q: %v", stmt, err)
		}
	}
	return db
}

func assertMemoryOwnerCount(t *testing.T, db *gorm.DB, ownerID string, want int64) {
	t.Helper()
	var got int64
	if err := db.Table("memories").Where("owner_id = ?", ownerID).Count(&got).Error; err != nil {
		t.Fatalf("count owner %s: %v", ownerID, err)
	}
	if got != want {
		t.Fatalf("owner %s count = %d, want %d", ownerID, got, want)
	}
}
