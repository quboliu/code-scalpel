package space

// 单测：Service.PromoteFile（Phase C2 按需提升）。
//
// 验证：
//   - A 提升自己的 markdown → 成功，返回 Document（source_space_item_id 正确、owner=A、私有）
//   - A 提升 B 的 markdown → 404（ErrItemNotFound，不泄露存在性）
//   - A 提升自己的非 markdown（graphviz）→ 400（ErrUnsupportedContent）
//
// 使用 glebarez/sqlite 内存库，建最小 DDL。
// task 202606012200-phase-c2-promote

import (
	"context"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// --- stubPromoter: DocCollectionPromoter 的测试桩 ---

type stubPromoter struct {
	called       bool
	userID       uuid.UUID
	itemID       uuid.UUID
	title        string
	markdown     string
	spaceUpdated time.Time
	returnErr    error
	returnDoc    *models.Document
}

func (s *stubPromoter) CreateFromSpaceFile(userID, spaceItemID uuid.UUID, title, markdown string, spaceUpdatedAt time.Time) (*models.Document, error) {
	s.called = true
	s.userID = userID
	s.itemID = spaceItemID
	s.title = title
	s.markdown = markdown
	s.spaceUpdated = spaceUpdatedAt
	if s.returnErr != nil {
		return nil, s.returnErr
	}
	if s.returnDoc != nil {
		return s.returnDoc, nil
	}
	// 默认构造一个 Document 模拟"建成功"
	doc := &models.Document{
		ID:                uuid.New(),
		CollectionID:      uuid.New(),
		Title:             title,
		Markdown:          markdown,
		CreatedBy:         userID,
		SourceSpaceItemID: &spaceItemID,
	}
	return doc, nil
}

// --- helpers ---

func newPromoteTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	stmts := []string{
		`CREATE TABLE project_space_items (
			id                   text primary key,
			project_id           text not null,
			owner_id             text not null,
			parent_id            text,
			path                 text not null,
			name                 text not null,
			item_type            text not null,
			file_kind            text not null default 'unknown',
			mime_type            text,
			extension            text,
			storage_backend      text not null default 'inline',
			current_revision_id  text,
			source_kind          text not null default 'manual',
			source_session_id    text,
			source_job_id        text,
			source_commit_hash   text,
			profile_role         text,
			profile_group_id     text,
			locale               text,
			visibility           text not null default 'project',
			metadata             text not null default '{}',
			path_ltree           text,
			subtree_version      integer not null default 0,
			created_by           text not null,
			updated_by           text not null,
			created_at           datetime,
			updated_at           datetime,
			deleted_at           datetime
		)`,
		`CREATE TABLE project_space_revisions (
			id               text primary key,
			item_id          text not null,
			project_id       text not null,
			version_no       integer not null,
			content_text     text,
			content_meta     text not null default '{}',
			object_key       text,
			size_bytes       integer not null default 0,
			checksum_sha256  text not null default '',
			encoding         text not null default 'utf-8',
			blob_id          text,
			parent_revision_id text,
			change_summary   text,
			created_by       text not null,
			created_at       datetime,
			deleted_at       datetime
		)`,
		`CREATE TABLE document_collections (
			id         text primary key,
			owner_id   text not null,
			name       text not null,
			slug       text not null,
			icon       text,
			description text,
			visibility text not null default 'private',
			sort_order integer not null default 0,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id                     text primary key,
			collection_id          text not null,
			parent_id              text,
			title                  text not null default '',
			icon                   text,
			tags                   text not null default '[]',
			content                text not null default '{}',
			markdown               text,
			framework              text,
			attachments            text not null default '{}',
			bound_template_version_id text,
			current_revision_id    text,
			published_revision_id  text,
			forked_from_id text,
			forked_from_version_id text,
			source_space_item_id   text,
			sort_order             integer not null default 0,
			word_count             integer not null default 0,
			is_archived            integer not null default 0,
			is_pinned              integer not null default 0,
			created_by             text not null,
			created_at             datetime,
			updated_at             datetime
		)`,
	}
	for _, s := range stmts {
		if err := db.Exec(s).Error; err != nil {
			t.Fatalf("create table: %v\nSQL: %s", err, s)
		}
	}
	return db
}

func insertSpaceItemForPromote(t *testing.T, db *gorm.DB, id, projectID, ownerID uuid.UUID, fileKind string) {
	t.Helper()
	now := time.Now()
	name := "readme.md"
	if fileKind != models.SpaceFileKindMarkdown {
		name = "graph.dot"
	}
	if err := db.Exec(
		`INSERT INTO project_space_items
			(id, project_id, owner_id, path, name, item_type, file_kind, storage_backend, source_kind, created_by, updated_by, created_at, updated_at, metadata, subtree_version)
		 VALUES (?, ?, ?, ?, ?, 'file', ?, 'inline', 'manual', ?, ?, ?, ?, '{}', 0)`,
		id.String(), projectID.String(), ownerID.String(),
		"docs/"+name, name, fileKind,
		ownerID.String(), ownerID.String(), now, now,
	).Error; err != nil {
		t.Fatalf("insert space item: %v", err)
	}
}

// --- 测试用例 ---

// TestPromoteFile_Success：A 提升自己的 markdown → 成功，
// source_space_item_id 对、created_by=A、私有（promoted doc 无 published_revision_id）。
func TestPromoteFile_Success(t *testing.T) {
	db := newPromoteTestDB(t)
	stub := &stubPromoter{}
	svc := &Service{repo: NewGormRepository(db), docPromoter: stub}

	userA := uuid.New()
	proj := uuid.New()
	itemID := uuid.New()
	insertSpaceItemForPromote(t, db, itemID, proj, userA, models.SpaceFileKindMarkdown)

	doc, err := svc.PromoteFile(context.Background(), itemID, userA)
	if err != nil {
		t.Fatalf("PromoteFile: %v", err)
	}
	if !stub.called {
		t.Fatal("CreateFromSpaceFile was not called")
	}
	if stub.itemID != itemID {
		t.Fatalf("source_space_item_id = %s, want %s", stub.itemID, itemID)
	}
	if stub.userID != userA {
		t.Fatalf("userID = %s, want %s", stub.userID, userA)
	}
	if doc == nil {
		t.Fatal("returned document is nil")
	}
	if doc.SourceSpaceItemID == nil || *doc.SourceSpaceItemID != itemID {
		t.Fatalf("doc.SourceSpaceItemID = %v, want %s", doc.SourceSpaceItemID, itemID)
	}
	if doc.CreatedBy != userA {
		t.Fatalf("doc.CreatedBy = %s, want %s", doc.CreatedBy, userA)
	}
	// 新建 doc 无 published_revision_id → 私有
	if doc.PublishedRevisionID != nil {
		t.Fatal("promoted doc should be private (no published_revision_id)")
	}
}

// TestPromoteFile_OtherOwner：A 尝试提升 B 的 markdown → ErrItemNotFound（防越权）。
func TestPromoteFile_OtherOwner(t *testing.T) {
	db := newPromoteTestDB(t)
	stub := &stubPromoter{}
	svc := &Service{repo: NewGormRepository(db), docPromoter: stub}

	userA := uuid.New()
	userB := uuid.New()
	proj := uuid.New()
	itemB := uuid.New()
	insertSpaceItemForPromote(t, db, itemB, proj, userB, models.SpaceFileKindMarkdown)

	_, err := svc.PromoteFile(context.Background(), itemB, userA)
	if err == nil {
		t.Fatal("expected error when A promotes B's file, got nil")
	}
	if err != ErrItemNotFound {
		t.Fatalf("expected ErrItemNotFound, got %v", err)
	}
	if stub.called {
		t.Fatal("CreateFromSpaceFile should not be called when owner check fails")
	}
}

// TestPromoteFile_NonMarkdown：A 提升自己的非 markdown 文件 → ErrUnsupportedContent。
func TestPromoteFile_NonMarkdown(t *testing.T) {
	db := newPromoteTestDB(t)
	stub := &stubPromoter{}
	svc := &Service{repo: NewGormRepository(db), docPromoter: stub}

	userA := uuid.New()
	proj := uuid.New()
	itemID := uuid.New()
	insertSpaceItemForPromote(t, db, itemID, proj, userA, models.SpaceFileKindGraphviz)

	_, err := svc.PromoteFile(context.Background(), itemID, userA)
	if err == nil {
		t.Fatal("expected error for non-markdown file, got nil")
	}
	if err != ErrUnsupportedContent {
		t.Fatalf("expected ErrUnsupportedContent, got %v", err)
	}
	if stub.called {
		t.Fatal("CreateFromSpaceFile should not be called for non-markdown files")
	}
}
