package assetcore

import (
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

func TestForkColumnsStepRenamesAndAsserts(t *testing.T) {
	db := newForkColumnsTestDB(t, false)
	docForkID := uuid.NewString()
	docRevID := uuid.NewString()
	diagramForkID := uuid.NewString()
	templateForkID := uuid.NewString()
	ownerID := uuid.NewString()
	routineForkID := uuid.NewString()

	insertForkColumnRows(t, db, docForkID, docRevID, diagramForkID, templateForkID, ownerID, routineForkID)

	if err := migrateForkColumns(db); err != nil {
		t.Fatalf("migrateForkColumns: %v", err)
	}

	assertColumn(t, db, "documents", "forked_from_id", true)
	assertColumn(t, db, "documents", "forked_from_version_id", true)
	assertColumn(t, db, "diagram_sets", "forked_from_id", true)
	assertColumn(t, db, "diagram_templates", "forked_from_id", true)
	assertColumn(t, db, "routines", "owner_id", true)
	assertColumn(t, db, "routines", "forked_from_id", true)
	assertColumn(t, db, "skills", "forked_from_id", true)
	assertColumn(t, db, "document_templates", "forked_from_id", true)

	assertColumn(t, db, "documents", oldDocumentForkIDCol, false)
	assertColumn(t, db, "documents", oldDocumentForkVersionIDCol, false)
	assertColumn(t, db, "diagram_sets", oldDiagramSetForkIDCol, false)
	assertColumn(t, db, "diagram_templates", oldDiagramTemplateForkIDCol, false)
	assertColumn(t, db, "routines", oldRoutineForkIDCol, false)

	assertNonNullCount(t, db, "documents", "forked_from_id", 1)
	assertNonNullCount(t, db, "documents", "forked_from_version_id", 1)
	assertNonNullCount(t, db, "diagram_sets", "forked_from_id", 1)
	assertNonNullCount(t, db, "diagram_templates", "forked_from_id", 1)
	assertNonNullCount(t, db, "routines", "owner_id", 2)
	assertNonNullCount(t, db, "routines", "forked_from_id", 1)

	if err := migrateForkColumns(db); err != nil {
		t.Fatalf("migrateForkColumns rerun: %v", err)
	}
}

func TestForkColumnsStepHandlesAutoMigratedNewColumns(t *testing.T) {
	db := newForkColumnsTestDB(t, true)
	insertForkColumnRows(t, db, uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString())

	if err := migrateForkColumns(db); err != nil {
		t.Fatalf("migrateForkColumns: %v", err)
	}

	assertColumn(t, db, "documents", oldDocumentForkIDCol, false)
	assertColumn(t, db, "diagram_sets", oldDiagramSetForkIDCol, false)
	assertColumn(t, db, "diagram_templates", oldDiagramTemplateForkIDCol, false)
	assertColumn(t, db, "routines", oldRoutineForkIDCol, false)
	assertNonNullCount(t, db, "documents", "forked_from_id", 1)
	assertNonNullCount(t, db, "routines", "owner_id", 2)
}

func TestForkColumnsStepFailsWhenColumnMissing(t *testing.T) {
	db := newTestDB(t)
	if err := db.Exec(`CREATE TABLE documents (id TEXT PRIMARY KEY)`).Error; err != nil {
		t.Fatalf("create documents: %v", err)
	}
	err := renameColumnPreservingNonNullCount(db, "documents", oldDocumentForkIDCol, "forked_from_id")
	if err == nil {
		t.Fatal("renameColumnPreservingNonNullCount err = nil, want failure")
	}
	if !strings.Contains(err.Error(), "neither "+oldDocumentForkIDCol+" nor forked_from_id") {
		t.Fatalf("err = %v, want missing-column failure", err)
	}
}

func newForkColumnsTestDB(t *testing.T, includeNewColumns bool) *gorm.DB {
	t.Helper()
	db := newTestDB(t)
	stmts := []string{
		fmt.Sprintf(`CREATE TABLE documents (
			id TEXT PRIMARY KEY,
			%s TEXT,
			%s TEXT
		)`, oldDocumentForkIDCol, oldDocumentForkVersionIDCol),
		fmt.Sprintf(`CREATE TABLE diagram_sets (
			id TEXT PRIMARY KEY,
			%s TEXT
		)`, oldDiagramSetForkIDCol),
		fmt.Sprintf(`CREATE TABLE diagram_templates (
			id TEXT PRIMARY KEY,
			%s TEXT
		)`, oldDiagramTemplateForkIDCol),
		fmt.Sprintf(`CREATE TABLE routines (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			%s TEXT
		)`, oldRoutineForkIDCol),
		`CREATE TABLE skills (
			id TEXT PRIMARY KEY
		)`,
		`CREATE TABLE document_templates (
			id TEXT PRIMARY KEY
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create fork columns schema: %v", err)
		}
	}
	if includeNewColumns {
		for _, stmt := range []string{
			`ALTER TABLE documents ADD COLUMN forked_from_id TEXT`,
			`ALTER TABLE documents ADD COLUMN forked_from_version_id TEXT`,
			`ALTER TABLE diagram_sets ADD COLUMN forked_from_id TEXT`,
			`ALTER TABLE diagram_templates ADD COLUMN forked_from_id TEXT`,
			`ALTER TABLE routines ADD COLUMN owner_id TEXT`,
			`ALTER TABLE routines ADD COLUMN forked_from_id TEXT`,
		} {
			if err := db.Exec(stmt).Error; err != nil {
				t.Fatalf("add auto-migrated new column: %v", err)
			}
		}
	}
	return db
}

func insertForkColumnRows(t *testing.T, db *gorm.DB, docForkID, docRevID, diagramForkID, templateForkID, ownerID, routineForkID string) {
	t.Helper()
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{fmt.Sprintf(`INSERT INTO documents (id, %s, %s) VALUES (?, ?, ?)`, oldDocumentForkIDCol, oldDocumentForkVersionIDCol), []any{uuid.NewString(), docForkID, docRevID}},
		{fmt.Sprintf(`INSERT INTO documents (id, %s, %s) VALUES (?, NULL, NULL)`, oldDocumentForkIDCol, oldDocumentForkVersionIDCol), []any{uuid.NewString()}},
		{fmt.Sprintf(`INSERT INTO diagram_sets (id, %s) VALUES (?, ?)`, oldDiagramSetForkIDCol), []any{uuid.NewString(), diagramForkID}},
		{fmt.Sprintf(`INSERT INTO diagram_templates (id, %s) VALUES (?, ?)`, oldDiagramTemplateForkIDCol), []any{uuid.NewString(), templateForkID}},
		{fmt.Sprintf(`INSERT INTO routines (id, user_id, %s) VALUES (?, ?, ?)`, oldRoutineForkIDCol), []any{uuid.NewString(), ownerID, routineForkID}},
		{fmt.Sprintf(`INSERT INTO routines (id, user_id, %s) VALUES (?, ?, NULL)`, oldRoutineForkIDCol), []any{uuid.NewString(), uuid.NewString()}},
		{`INSERT INTO skills (id) VALUES (?)`, []any{uuid.NewString()}},
		{`INSERT INTO document_templates (id) VALUES (?)`, []any{uuid.NewString()}},
	} {
		if err := db.Exec(stmt.sql, stmt.args...).Error; err != nil {
			t.Fatalf("insert fork column row: %v", err)
		}
	}
}

func assertColumn(t *testing.T, db *gorm.DB, table, column string, want bool) {
	t.Helper()
	if got := db.Migrator().HasColumn(table, column); got != want {
		t.Fatalf("HasColumn(%s.%s) = %v, want %v", table, column, got, want)
	}
}

func assertNonNullCount(t *testing.T, db *gorm.DB, table, column string, want int64) {
	t.Helper()
	got, err := countNonNull(db, table, column)
	if err != nil {
		t.Fatalf("countNonNull(%s.%s): %v", table, column, err)
	}
	if got != want {
		t.Fatalf("non-null %s.%s = %d, want %d", table, column, got, want)
	}
}
