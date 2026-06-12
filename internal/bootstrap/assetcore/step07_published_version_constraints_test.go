package assetcore

import (
	"strings"
	"testing"
)

func TestPublishedVersionConstraintsIdempotent(t *testing.T) {
	db := newTestDB(t)
	stmts := []string{
		`CREATE TABLE diagram_sets (id TEXT PRIMARY KEY, published_version_id TEXT)`,
		`CREATE TABLE diagram_set_versions (id TEXT PRIMARY KEY, diagram_set_id TEXT)`,
		`CREATE TABLE document_templates (id TEXT PRIMARY KEY, published_version_id TEXT)`,
		`CREATE TABLE document_template_versions (id TEXT PRIMARY KEY, template_id TEXT)`,
		`CREATE TABLE diagram_templates (id TEXT PRIMARY KEY, published_version_id TEXT)`,
		`CREATE TABLE diagram_template_versions (id TEXT PRIMARY KEY, template_id TEXT)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("exec %q: %v", stmt, err)
		}
	}

	if err := migratePublishedVersionConstraints(db); err != nil {
		t.Fatalf("migratePublishedVersionConstraints first: %v", err)
	}
	if err := migratePublishedVersionConstraints(db); err != nil {
		t.Fatalf("migratePublishedVersionConstraints second: %v", err)
	}

	for _, ref := range publishedVersionRefs {
		if !db.Migrator().HasIndex(ref.Table, ref.IndexName) {
			t.Fatalf("%s index %s missing after migration", ref.Table, ref.IndexName)
		}
	}
}

func TestPublishedVersionPostgresStatementsAreGuarded(t *testing.T) {
	for _, ref := range publishedVersionRefs {
		stmts := publishedVersionStatements("postgres", ref)
		if len(stmts) != 2 {
			t.Fatalf("%s postgres statements = %d, want 2", ref.Table, len(stmts))
		}
		if !strings.Contains(strings.ToLower(stmts[0]), "create index if not exists") {
			t.Fatalf("%s index statement is not idempotent: %s", ref.Table, stmts[0])
		}
		if !containsPublishedVersionGuard(stmts[1]) {
			t.Fatalf("%s fk statement is not guarded: %s", ref.Table, stmts[1])
		}
	}
}

func containsPublishedVersionGuard(stmt string) bool {
	normalized := strings.ToLower(stmt)
	return strings.Contains(normalized, "pg_constraint") &&
		strings.Contains(normalized, "if not exists") &&
		strings.Contains(normalized, "foreign key (published_version_id)")
}
