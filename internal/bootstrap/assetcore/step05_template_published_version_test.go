package assetcore

import (
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

func TestTemplatePublishedVersionStepBackfillsAndAsserts(t *testing.T) {
	db := newTemplatePublishedVersionTestDB(t)
	docPublicID, docBrokenID, docDraftID, docDefaultID := seedTemplatePublishedVersionRows(t, db, "document_templates")
	diagramPublicID, diagramBrokenID, diagramDraftID, diagramDefaultID := seedTemplatePublishedVersionRows(t, db, "diagram_templates")

	if err := migrateTemplatePublishedVersion(db, false); err != nil {
		t.Fatalf("migrateTemplatePublishedVersion: %v", err)
	}

	assertTemplatePublishedVersionRow(t, db, "document_templates", docPublicID, templateVisibilityPublic, &docDefaultID)
	assertTemplatePublishedVersionRow(t, db, "document_templates", docBrokenID, templateVisibilityPrivate, nil)
	assertTemplatePublishedVersionRow(t, db, "document_templates", docDraftID, templateVisibilityPrivate, nil)
	assertTemplatePublishedVersionRow(t, db, "diagram_templates", diagramPublicID, templateVisibilityPublic, &diagramDefaultID)
	assertTemplatePublishedVersionRow(t, db, "diagram_templates", diagramBrokenID, templateVisibilityPrivate, nil)
	assertTemplatePublishedVersionRow(t, db, "diagram_templates", diagramDraftID, templateVisibilityPrivate, nil)

	if err := migrateTemplatePublishedVersion(db, false); err != nil {
		t.Fatalf("migrateTemplatePublishedVersion rerun: %v", err)
	}
}

func TestTemplatePublishedVersionStepTightensPublicRowsWithoutDefault(t *testing.T) {
	db := newTemplatePublishedVersionTestDB(t)
	_, _, _, _ = seedTemplatePublishedVersionRows(t, db, "document_templates")
	_, _, _, _ = seedTemplatePublishedVersionRows(t, db, "diagram_templates")

	if err := migrateTemplatePublishedVersionTable(db, "document_templates", false); err != nil {
		t.Fatalf("migrateTemplatePublishedVersionTable: %v", err)
	}

	assertTemplatePublishedVersionRow(t, db, "document_templates", loadTemplateBrokenID(t, db, "document_templates"), templateVisibilityPrivate, nil)
}

func TestTemplatePublishedVersionConvergedFailsOnPublicWithoutPointer(t *testing.T) {
	db := newTemplatePublishedVersionTestDB(t)
	if err := db.Exec(`ALTER TABLE document_templates ADD COLUMN published_version_id text`).Error; err != nil {
		t.Fatalf("add published_version_id: %v", err)
	}
	id := uuid.New()
	if err := db.Exec(
		`INSERT INTO document_templates (id, visibility, default_version_id, published_version_id) VALUES (?, ?, ?, ?)`,
		id.String(), templateVisibilityPublic, uuid.NewString(), nil,
	).Error; err != nil {
		t.Fatalf("insert broken public template: %v", err)
	}

	err := assertTemplatePublishedVersionConverged(db, "document_templates")
	if err == nil {
		t.Fatal("assertTemplatePublishedVersionConverged err = nil, want failure")
	}
	if !strings.Contains(err.Error(), "public rows without published_version_id") {
		t.Fatalf("err = %v, want public pointer invariant failure", err)
	}
}

func newTemplatePublishedVersionTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db := newTestDB(t)
	for _, stmt := range []string{
		`CREATE TABLE document_templates (
			id TEXT PRIMARY KEY,
			visibility TEXT,
			default_version_id TEXT
		)`,
		`CREATE TABLE diagram_templates (
			id TEXT PRIMARY KEY,
			visibility TEXT,
			default_version_id TEXT
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create template migration schema: %v", err)
		}
	}
	return db
}

func seedTemplatePublishedVersionRows(t *testing.T, db *gorm.DB, table string) (uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID) {
	t.Helper()
	publicID := uuid.New()
	brokenID := uuid.New()
	draftID := uuid.New()
	defaultID := uuid.New()
	for _, row := range []struct {
		id               uuid.UUID
		visibility       string
		defaultVersionID any
	}{
		{id: publicID, visibility: templateVisibilityPublic, defaultVersionID: defaultID.String()},
		{id: brokenID, visibility: templateVisibilityPublic, defaultVersionID: nil},
		{id: draftID, visibility: templateVisibilityPrivate, defaultVersionID: uuid.NewString()},
	} {
		if err := db.Exec(
			"INSERT INTO "+table+" (id, visibility, default_version_id) VALUES (?, ?, ?)",
			row.id.String(), row.visibility, row.defaultVersionID,
		).Error; err != nil {
			t.Fatalf("insert %s row: %v", table, err)
		}
	}
	return publicID, brokenID, draftID, defaultID
}

func assertTemplatePublishedVersionRow(t *testing.T, db *gorm.DB, table string, id uuid.UUID, wantVisibility string, wantPublishedVersionID *uuid.UUID) {
	t.Helper()
	var row struct {
		Visibility         string
		PublishedVersionID *string `gorm:"column:published_version_id"`
	}
	if err := db.Table(table).
		Select("visibility, published_version_id").
		Where("id = ?", id.String()).
		First(&row).Error; err != nil {
		t.Fatalf("load %s %s: %v", table, id, err)
	}
	if row.Visibility != wantVisibility {
		t.Fatalf("%s %s visibility = %q, want %q", table, id, row.Visibility, wantVisibility)
	}
	if wantPublishedVersionID == nil {
		if row.PublishedVersionID != nil {
			t.Fatalf("%s %s published_version_id = %v, want nil", table, id, *row.PublishedVersionID)
		}
		return
	}
	if row.PublishedVersionID == nil || *row.PublishedVersionID != wantPublishedVersionID.String() {
		t.Fatalf("%s %s published_version_id = %v, want %s", table, id, row.PublishedVersionID, wantPublishedVersionID)
	}
}

func loadTemplateBrokenID(t *testing.T, db *gorm.DB, table string) uuid.UUID {
	t.Helper()
	var id string
	if err := db.Table(table).
		Where("default_version_id IS NULL").
		Pluck("id", &id).Error; err != nil {
		t.Fatalf("load broken id: %v", err)
	}
	return uuid.MustParse(id)
}
