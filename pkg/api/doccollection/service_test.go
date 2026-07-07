package doccollection

import (
	"database/sql"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestDeleteCollectionRejectsCreationDrafts(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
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
	svc := NewService(NewGormRepository(db))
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

func TestDocumentPublishServesPublishedSnapshotToNonOwner(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	otherID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()
	publishedMarkdown := "# Published\n\nBody v1"

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, publishedMarkdown)

	published, err := svc.Publish(ownerID, documentID, nil)
	if err != nil {
		t.Fatalf("Publish: %v", err)
	}
	if published.PublishedRevisionID == nil {
		t.Fatalf("published_revision_id is nil, want revision pointer")
	}
	if ToDocumentResponse(published).HasUnpublishedChanges {
		t.Fatalf("freshly published document should not have unpublished changes")
	}

	nonOwner, err := svc.GetDocument(documentID, otherID)
	if err != nil {
		t.Fatalf("non-owner GetDocument after publish: %v", err)
	}
	if nonOwner.Markdown != publishedMarkdown {
		t.Fatalf("non-owner markdown = %q, want published snapshot", nonOwner.Markdown)
	}

	updatedMarkdown := "# Draft\n\nBody v2"
	ownerDraft, err := svc.UpdateDocument(documentID, ownerID, UpdateDocumentRequest{Markdown: &updatedMarkdown})
	if err != nil {
		t.Fatalf("owner UpdateDocument: %v", err)
	}
	if ownerDraft.Markdown != updatedMarkdown {
		t.Fatalf("owner markdown = %q, want live draft", ownerDraft.Markdown)
	}
	if !ToDocumentResponse(ownerDraft).HasUnpublishedChanges {
		t.Fatalf("owner response has_unpublished_changes = false, want true after live markdown edit")
	}

	nonOwnerAfterEdit, err := svc.GetDocument(documentID, otherID)
	if err != nil {
		t.Fatalf("non-owner GetDocument after owner edit: %v", err)
	}
	if nonOwnerAfterEdit.Markdown != publishedMarkdown {
		t.Fatalf("non-owner markdown after edit = %q, want old published snapshot", nonOwnerAfterEdit.Markdown)
	}
	// has_unpublished_changes 是 owner-only 信号：公共/非 owner 视图必须恒为 false，
	// 不能泄漏「作者有未发布草稿」给公共读者（primary 决策，见 applyPublishedSnapshotsForPublic）。
	if ToDocumentResponse(nonOwnerAfterEdit).HasUnpublishedChanges {
		t.Fatalf("non-owner response has_unpublished_changes = true, want false (owner-only signal must not leak)")
	}
}

func TestDocumentUnpublishHidesPublicDocument(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	otherID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, "# Temporary public article")

	if _, err := svc.Publish(ownerID, documentID, nil); err != nil {
		t.Fatalf("Publish: %v", err)
	}
	rows, total, err := svc.ListPublicDocuments(PublicDocumentListFilter{Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("ListPublicDocuments after publish: %v", err)
	}
	if total != 1 || !containsDocumentID(rows, documentID) {
		t.Fatalf("public list after publish total=%d rows=%+v, want published document", total, rows)
	}
	if rows[0].Markdown != "# Temporary public article" {
		t.Fatalf("public list markdown = %q, want published snapshot", rows[0].Markdown)
	}

	unpublished, err := svc.Unpublish(ownerID, documentID)
	if err != nil {
		t.Fatalf("Unpublish: %v", err)
	}
	if unpublished.PublishedRevisionID != nil {
		t.Fatalf("published_revision_id = %v, want nil after unpublish", unpublished.PublishedRevisionID)
	}
	if _, err := svc.GetDocument(documentID, otherID); !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("non-owner GetDocument after unpublish err = %v, want ErrDocumentNotFound", err)
	}
	rows, total, err = svc.ListPublicDocuments(PublicDocumentListFilter{Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("ListPublicDocuments after unpublish: %v", err)
	}
	if total != 0 || containsDocumentID(rows, documentID) {
		t.Fatalf("public list after unpublish total=%d rows=%+v, want document hidden", total, rows)
	}
}

func TestDocumentPublishRejectsStaleExpectedRevision(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, "# V1")

	published, err := svc.Publish(ownerID, documentID, nil)
	if err != nil {
		t.Fatalf("initial Publish: %v", err)
	}
	if published.CurrentRevisionID == nil {
		t.Fatalf("current_revision_id is nil after publish")
	}
	staleExpected := *published.CurrentRevisionID
	newRevisionID := uuid.New()
	insertDocCollectionTestRevision(t, db, newRevisionID, documentID, ownerID, &staleExpected, "# V2")
	if err := db.Model(&models.Document{}).
		Where("id = ?", documentID).
		Update("current_revision_id", newRevisionID).Error; err != nil {
		t.Fatalf("advance current revision: %v", err)
	}

	if _, err := svc.Publish(ownerID, documentID, &staleExpected); !errors.Is(err, ErrVersionConflict) {
		t.Fatalf("Publish stale expected err = %v, want ErrVersionConflict", err)
	}
}

func TestDocumentPublishUnpublishRequireOwner(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	collaboratorID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, "# Shared live")
	insertDocCollectionTestCollaborator(t, db, documentID, collaboratorID, models.DocumentCollaboratorEditor)

	readable, err := svc.GetDocument(documentID, collaboratorID)
	if err != nil {
		t.Fatalf("collaborator GetDocument: %v", err)
	}
	if readable.Markdown != "# Shared live" {
		t.Fatalf("collaborator markdown = %q, want live document", readable.Markdown)
	}

	if _, err := svc.Publish(collaboratorID, documentID, nil); !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("collaborator Publish err = %v, want ErrDocumentNotFound", err)
	}
	if _, err := svc.Publish(ownerID, documentID, nil); err != nil {
		t.Fatalf("owner Publish: %v", err)
	}
	if _, err := svc.Unpublish(collaboratorID, documentID); !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("collaborator Unpublish err = %v, want ErrDocumentNotFound", err)
	}
}

func TestDocumentTemplateBindingLifecycle(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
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

// TestForkPublishedDocumentCreatesPrivateCopy 验证 fork 一个已发布文档成功：
// 新副本 owner=forkUser，forked_from=源 ID，未发布（私有），位于 forkUser 的 default collection。
func TestForkPublishedDocumentCreatesPrivateCopy(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	forkUserID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()
	publishedMarkdown := "# 公开文档\n\n正文内容。"

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, publishedMarkdown)

	// 发布文档
	if _, err := svc.Publish(ownerID, documentID, nil); err != nil {
		t.Fatalf("Publish: %v", err)
	}

	// forkUser fork 已发布文档
	forked, err := svc.ForkDocument(forkUserID, documentID)
	if err != nil {
		t.Fatalf("ForkDocument: %v", err)
	}
	if forked.CreatedBy != forkUserID {
		t.Fatalf("fork created_by = %v, want %s", forked.CreatedBy, forkUserID)
	}
	if forked.ForkedFromID == nil || *forked.ForkedFromID != documentID {
		t.Fatalf("fork forked_from_id = %v, want %s", forked.ForkedFromID, documentID)
	}
	if forked.ForkedFromVersionID == nil {
		t.Fatal("fork forked_from_version_id = nil, want published revision id")
	}
	if forked.PublishedRevisionID != nil {
		t.Fatalf("fork published_revision_id = %v, want nil (private)", forked.PublishedRevisionID)
	}
	if forked.ID == documentID {
		t.Fatalf("fork id must differ from source id")
	}
	if forked.Markdown != publishedMarkdown {
		t.Fatalf("fork markdown = %q, want published snapshot", forked.Markdown)
	}
	_, err = svc.ForkDocument(forkUserID, documentID)
	if !errors.Is(err, ErrForkAlreadyExists) {
		t.Fatalf("second ForkDocument err = %v, want ErrForkAlreadyExists", err)
	}
	if !strings.Contains(err.Error(), forked.ID.String()) {
		t.Fatalf("second ForkDocument err = %v, want existing fork id %s", err, forked.ID)
	}
}

// TestForkPrivateDocumentReturnsNotFound 验证 fork 未发布文档返回 ErrDocumentNotFound。
func TestForkPrivateDocumentReturnsNotFound(t *testing.T) {
	db := newDocCollectionTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	forkUserID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()

	insertDocCollectionTestCollection(t, db, collectionID, ownerID, "ordinary")
	insertDocCollectionTestDocumentWithMarkdown(t, db, documentID, collectionID, ownerID, "# 私有草稿")

	// 未发布文档，forkUser 尝试 fork 应得 ErrDocumentNotFound
	if _, err := svc.ForkDocument(forkUserID, documentID); !errors.Is(err, ErrDocumentNotFound) {
		t.Fatalf("ForkDocument private doc err = %v, want ErrDocumentNotFound", err)
	}
}

func newDocCollectionTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("doccollection_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})

	stmts := []string{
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
			visibility text not null,
			parent_id text,
			created_by text not null,
			title text not null,
			icon text,
			tags text,
			content text,
			markdown text,
			framework text,
			attachments text,
			current_revision_id text,
			published_revision_id text,
			bound_template_version_id text,
			forked_from_id text,
			forked_from_version_id text,
			source_space_item_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_revisions (
			id text primary key,
			document_id text not null,
			parent_revision_id text,
			markdown_snapshot text,
			content_snapshot text,
			patch_json text,
			session_id text,
			proposal_id text,
			document_template_version_id text,
			source_project_ids text,
			diagram_usages text,
			change_kind text,
			apply_mode text,
			summary text,
			created_by text not null,
			created_at datetime
		)`,
		`CREATE TABLE document_collaborators (
			id text primary key,
			document_id text not null,
			user_id text not null,
			role text not null,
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
			published_version_id text,
			forked_from_id text,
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
		`INSERT INTO document_collections (id, owner_id, name, slug, sort_order) VALUES (?, ?, ?, ?, ?)`,
		id.String(),
		ownerID.String(),
		"test collection",
		slug,
		0,
	).Error; err != nil {
		t.Fatalf("insert collection: %v", err)
	}
}

func insertDocCollectionTestDocument(t *testing.T, db *gorm.DB, id, collectionID, userID uuid.UUID) {
	t.Helper()
	insertDocCollectionTestDocumentWithMarkdown(t, db, id, collectionID, userID, "")
}

func insertDocCollectionTestDocumentWithMarkdown(t *testing.T, db *gorm.DB, id, collectionID, userID uuid.UUID, markdown string) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, title, tags, content, markdown, attachments, sort_order, word_count, is_archived, is_pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		collectionID.String(),
		userID.String(),
		models.DocumentVisibilityPrivate,
		userID.String(),
		"test document",
		"[]",
		"{}",
		markdown,
		"{}",
		0,
		computeWordCount(markdown),
		false,
		false,
	).Error; err != nil {
		t.Fatalf("insert document: %v", err)
	}
}

func insertDocCollectionTestRevision(t *testing.T, db *gorm.DB, id, documentID, userID uuid.UUID, parentID *uuid.UUID, markdown string) {
	t.Helper()

	var parent any
	if parentID != nil {
		parent = parentID.String()
	}
	if err := db.Exec(
		`INSERT INTO document_revisions (
			id, document_id, parent_revision_id, markdown_snapshot, content_snapshot, patch_json,
			source_project_ids, diagram_usages, change_kind, apply_mode, summary, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		documentID.String(),
		parent,
		markdown,
		"{}",
		"{}",
		"[]",
		"[]",
		models.DocumentRevisionChangeManual,
		models.DocumentApplyModeConfirm,
		"test revision",
		userID.String(),
	).Error; err != nil {
		t.Fatalf("insert revision: %v", err)
	}
}

func insertDocCollectionTestCollaborator(t *testing.T, db *gorm.DB, documentID, userID uuid.UUID, role string) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO document_collaborators (id, document_id, user_id, role) VALUES (?, ?, ?, ?)`,
		uuid.New().String(),
		documentID.String(),
		userID.String(),
		role,
	).Error; err != nil {
		t.Fatalf("insert collaborator: %v", err)
	}
}

func containsDocumentID(rows []models.Document, id uuid.UUID) bool {
	for i := range rows {
		if rows[i].ID == id {
			return true
		}
	}
	return false
}

func insertDocCollectionTestTemplate(t *testing.T, db *gorm.DB, id uuid.UUID, ownerID *uuid.UUID, defaultVersionID uuid.UUID) {
	t.Helper()

	var owner any
	visibility := models.DocumentTemplateVisibilityPublic
	if ownerID != nil {
		owner = ownerID.String()
		visibility = models.DocumentTemplateVisibilityPrivate
	}
	if err := db.Exec(
		`INSERT INTO document_templates (id, slug, name, tags, visibility, owner_id, default_version_id, published_version_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		"test-template",
		"Test Template",
		"[]",
		visibility,
		owner,
		defaultVersionID.String(),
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
