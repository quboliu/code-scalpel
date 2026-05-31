package doccollection

import (
	"database/sql"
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

func TestDocumentTemplateBindingLifecycle(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(db)
	userID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()
	templateID := uuid.New()
	version1ID := uuid.New()
	version2ID := uuid.New()
	versionID := version1ID.String()

	insertDocCollectionTestCollection(t, db, collectionID, userID, "ordinary")
	insertDocCollectionTestDocument(t, db, documentID, collectionID, userID)
	insertDocCollectionTestTemplate(t, db, templateID, nil, version1ID)
	insertDocCollectionTestTemplateVersion(t, db, version1ID, templateID, 1, "# V1")

	bound, err := svc.SetDocumentTemplateBinding(documentID, userID, DocumentTemplateBindingRequest{
		TemplateVersionID: &versionID,
	})
	if err != nil {
		t.Fatalf("SetDocumentTemplateBinding bind: %v", err)
	}
	if !bound.Bound || bound.BoundTemplateVersionID == nil || *bound.BoundTemplateVersionID != version1ID.String() {
		t.Fatalf("bound response = %+v, want v1 binding", bound)
	}
	if bound.IsOutdated {
		t.Fatalf("bound is_outdated = true, want false")
	}
	if bound.Template == nil || bound.Template.ID != templateID.String() || bound.Template.Name == "" {
		t.Fatalf("template summary = %+v, want template", bound.Template)
	}
	if bound.VersionNo == nil || *bound.VersionNo != 1 {
		t.Fatalf("version_no = %v, want 1", bound.VersionNo)
	}

	insertDocCollectionTestTemplateVersion(t, db, version2ID, templateID, 2, "# V2")
	if err := db.Exec(`UPDATE document_templates SET default_version_id = ? WHERE id = ?`, version2ID.String(), templateID.String()).Error; err != nil {
		t.Fatalf("advance default version: %v", err)
	}

	outdated, err := svc.GetDocumentTemplateBinding(documentID, userID)
	if err != nil {
		t.Fatalf("GetDocumentTemplateBinding outdated: %v", err)
	}
	if !outdated.Bound || !outdated.IsOutdated {
		t.Fatalf("outdated response = %+v, want bound outdated", outdated)
	}
	if outdated.LatestVersionID == nil || *outdated.LatestVersionID != version2ID.String() {
		t.Fatalf("latest_version_id = %v, want v2", outdated.LatestVersionID)
	}
	if outdated.LatestVersionNo == nil || *outdated.LatestVersionNo != 2 {
		t.Fatalf("latest_version_no = %v, want 2", outdated.LatestVersionNo)
	}

	upgraded, err := svc.UpgradeDocumentTemplateBinding(documentID, userID)
	if err != nil {
		t.Fatalf("UpgradeDocumentTemplateBinding: %v", err)
	}
	if !upgraded.Bound || upgraded.BoundTemplateVersionID == nil || *upgraded.BoundTemplateVersionID != version2ID.String() {
		t.Fatalf("upgraded response = %+v, want v2 binding", upgraded)
	}
	if upgraded.IsOutdated {
		t.Fatalf("upgraded is_outdated = true, want false")
	}

	cleared, err := svc.SetDocumentTemplateBinding(documentID, userID, DocumentTemplateBindingRequest{})
	if err != nil {
		t.Fatalf("SetDocumentTemplateBinding clear: %v", err)
	}
	if cleared.Bound {
		t.Fatalf("cleared response = %+v, want unbound", cleared)
	}
	var stored sql.NullString
	if err := db.Raw(`SELECT bound_template_version_id FROM documents WHERE id = ?`, documentID.String()).Scan(&stored).Error; err != nil {
		t.Fatalf("select bound_template_version_id: %v", err)
	}
	if stored.Valid {
		t.Fatalf("stored bound_template_version_id = %v, want nil", stored.String)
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
			parent_id text,
			created_by text not null,
			title text not null,
			icon text,
			tags text,
			content text,
			markdown text,
			framework text,
			attachments text,
			bound_template_version_id text,
			current_revision_id text,
			forked_from_document_id text,
			forked_from_revision_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_templates (
			id text primary key,
			slug text not null,
			name text not null,
			description text,
			category text,
			tags text not null,
			visibility text not null,
			owner_id text,
			scope_project_id text,
			default_version_id text,
			status text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null,
			schema_version int not null default 0,
			paradigm_json jsonb not null default '{}',
			variables_schema text not null,
			diagram_slots text not null,
			sample_context text not null,
			status text not null,
			created_by text,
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

func insertDocCollectionTestTemplate(t *testing.T, db *gorm.DB, id uuid.UUID, ownerID *uuid.UUID, defaultVersionID uuid.UUID) {
	t.Helper()

	var owner any
	visibility := models.DocumentTemplateVisibilitySystem
	if ownerID != nil {
		owner = ownerID.String()
		visibility = models.DocumentTemplateVisibilityPrivate
	}
	if err := db.Exec(
		`INSERT INTO document_templates (id, slug, name, tags, visibility, owner_id, default_version_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		"test-template",
		"Test Template",
		"[]",
		visibility,
		owner,
		defaultVersionID.String(),
		models.DocumentTemplateStatusActive,
	).Error; err != nil {
		t.Fatalf("insert template: %v", err)
	}
}

func insertDocCollectionTestTemplateVersion(t *testing.T, db *gorm.DB, id, templateID uuid.UUID, versionNo int, bodyMarkdown string) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO document_template_versions (id, template_id, version_no, body_markdown, schema_version, paradigm_json, variables_schema, diagram_slots, sample_context, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		templateID.String(),
		versionNo,
		bodyMarkdown,
		0,
		"{}",
		"{}",
		"[]",
		"{}",
		models.DocumentTemplateStatusActive,
	).Error; err != nil {
		t.Fatalf("insert template version: %v", err)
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
