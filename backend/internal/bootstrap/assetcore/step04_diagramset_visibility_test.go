package assetcore

import (
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

func TestDiagramSetVisibilityStepBackfillsAndAsserts(t *testing.T) {
	db := newDiagramSetMigrationTestDB(t)
	builtinID, publishedID, draftID, publishedVersionID := seedDiagramSetMigrationRows(t, db)

	if err := migrateDiagramSetVisibility(db, false); err != nil {
		t.Fatalf("migrateDiagramSetVisibility: %v", err)
	}

	rows := loadDiagramSetMigrationRows(t, db)
	if rows[builtinID.String()].Visibility != diagramSetVisibilityPublic {
		t.Fatalf("builtin visibility = %q, want public", rows[builtinID.String()].Visibility)
	}
	if rows[publishedID.String()].Visibility != diagramSetVisibilityPublic {
		t.Fatalf("published visibility = %q, want public", rows[publishedID.String()].Visibility)
	}
	if rows[draftID.String()].Visibility != diagramSetVisibilityPrivate {
		t.Fatalf("draft visibility = %q, want private", rows[draftID.String()].Visibility)
	}
	if rows[publishedID.String()].PublishedVersionID == nil || *rows[publishedID.String()].PublishedVersionID != publishedVersionID.String() {
		t.Fatalf("published_version_id = %v, want %s", rows[publishedID.String()].PublishedVersionID, publishedVersionID)
	}
	if rows[builtinID.String()].PublishedVersionID != nil {
		t.Fatalf("builtin published_version_id = %v, want nil", rows[builtinID.String()].PublishedVersionID)
	}
	if rows[draftID.String()].PublishedVersionID != nil {
		t.Fatalf("draft published_version_id = %v, want nil", rows[draftID.String()].PublishedVersionID)
	}

	if err := migrateDiagramSetVisibility(db, false); err != nil {
		t.Fatalf("migrateDiagramSetVisibility rerun: %v", err)
	}
}

func TestDiagramSetVisibilityStepFailsWhenPublishedVersionMissing(t *testing.T) {
	db := newDiagramSetMigrationTestDB(t)
	publishedID := uuid.New()
	if err := db.Exec(
		fmt.Sprintf(`INSERT INTO diagram_sets (id, source_kind, %s) VALUES (?, ?, ?)`, diagramSetOldPublishNoCol),
		publishedID.String(), "user", 7,
	).Error; err != nil {
		t.Fatalf("insert broken published diagram: %v", err)
	}

	err := migrateDiagramSetVisibility(db, false)
	if err == nil {
		t.Fatal("migrateDiagramSetVisibility err = nil, want failure")
	}
	if !strings.Contains(err.Error(), "published pointer count changed") {
		t.Fatalf("err = %v, want published pointer count assertion", err)
	}
}

func newDiagramSetMigrationTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db := newTestDB(t)
	for _, stmt := range []string{
		fmt.Sprintf(`CREATE TABLE diagram_sets (
			id TEXT PRIMARY KEY,
			source_kind TEXT NOT NULL,
			%s INTEGER
		)`, diagramSetOldPublishNoCol),
		`CREATE TABLE diagram_set_versions (
			id TEXT PRIMARY KEY,
			diagram_set_id TEXT NOT NULL,
			version_no INTEGER NOT NULL
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create diagram migration schema: %v", err)
		}
	}
	return db
}

func seedDiagramSetMigrationRows(t *testing.T, db *gorm.DB) (uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID) {
	t.Helper()
	builtinID := uuid.New()
	publishedID := uuid.New()
	draftID := uuid.New()
	publishedVersionID := uuid.New()

	for _, row := range []struct {
		id                 uuid.UUID
		sourceKind         string
		publishedVersionNo any
	}{
		{id: builtinID, sourceKind: "builtin", publishedVersionNo: nil},
		{id: publishedID, sourceKind: "user", publishedVersionNo: 2},
		{id: draftID, sourceKind: "ai_generated", publishedVersionNo: nil},
	} {
		if err := db.Exec(
			fmt.Sprintf(`INSERT INTO diagram_sets (id, source_kind, %s) VALUES (?, ?, ?)`, diagramSetOldPublishNoCol),
			row.id.String(), row.sourceKind, row.publishedVersionNo,
		).Error; err != nil {
			t.Fatalf("insert diagram row: %v", err)
		}
	}
	if err := db.Exec(
		`INSERT INTO diagram_set_versions (id, diagram_set_id, version_no) VALUES (?, ?, ?)`,
		publishedVersionID.String(), publishedID.String(), 2,
	).Error; err != nil {
		t.Fatalf("insert diagram version row: %v", err)
	}
	return builtinID, publishedID, draftID, publishedVersionID
}

type diagramSetMigrationRow struct {
	ID                 string  `gorm:"column:id"`
	Visibility         string  `gorm:"column:visibility"`
	PublishedVersionID *string `gorm:"column:published_version_id"`
}

func loadDiagramSetMigrationRows(t *testing.T, db *gorm.DB) map[string]diagramSetMigrationRow {
	t.Helper()
	var rows []diagramSetMigrationRow
	if err := db.Table("diagram_sets").
		Select("id, visibility, published_version_id").
		Find(&rows).Error; err != nil {
		t.Fatalf("load diagram migration rows: %v", err)
	}
	out := make(map[string]diagramSetMigrationRow, len(rows))
	for _, row := range rows {
		out[row.ID] = row
	}
	return out
}
