package space

// unit tests for Service.ListMyFiles（Phase C1 只读汇聚端点）。
// 使用 glebarez/sqlite 内存库验证：
//   - 只回自己的文件（owner 隔离）
//   - 按 file_kind 过滤
//   - 跨多个项目
//   - 用户 B 看不到用户 A 的文件
//
// task 202606012100-phase-c-aggregation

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

// newMyFilesTestDB 建 sqlite 内存库，创建最小 DDL（projects + project_space_items）。
func newMyFilesTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}

	stmts := []string{
		`CREATE TABLE projects (
			id   text primary key,
			name text not null,
			owner_id text not null,
			description text,
			visibility text not null default 'private',
			source_type text not null default 'git_url',
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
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
	}
	for _, s := range stmts {
		if err := db.Exec(s).Error; err != nil {
			t.Fatalf("create table: %v\nSQL: %s", err, s)
		}
	}
	return db
}

func insertProject(t *testing.T, db *gorm.DB, id uuid.UUID, name string) {
	t.Helper()
	now := time.Now()
	if err := db.Exec(
		`INSERT INTO projects (id, name, owner_id, visibility, source_type, created_at, updated_at)
		 VALUES (?, ?, ?, 'private', 'git_url', ?, ?)`,
		id.String(), name, id.String(), now, now,
	).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
}

func insertSpaceFile(t *testing.T, db *gorm.DB, itemID, projectID, ownerID uuid.UUID, fileKind string, updatedAt time.Time) {
	t.Helper()
	name := fileKind + "-" + itemID.String()[:8] + ".md"
	ext := ".md"
	switch fileKind {
	case models.SpaceFileKindGraphviz:
		name = "graph-" + itemID.String()[:8] + ".dot"
		ext = ".dot"
	case models.SpaceFileKindDrawio:
		name = "draw-" + itemID.String()[:8] + ".drawio"
		ext = ".drawio"
	}
	if err := db.Exec(
		`INSERT INTO project_space_items
			(id, project_id, owner_id, path, name, item_type, file_kind, extension, storage_backend, source_kind, created_by, updated_by, created_at, updated_at, metadata, subtree_version)
		 VALUES (?, ?, ?, ?, ?, 'file', ?, ?, 'inline', 'manual', ?, ?, ?, ?, '{}', 0)`,
		itemID.String(), projectID.String(), ownerID.String(),
		"docs/"+name, name, fileKind, ext,
		ownerID.String(), ownerID.String(),
		updatedAt, updatedAt,
	).Error; err != nil {
		t.Fatalf("insert space file: %v", err)
	}
}

func TestListMyFiles_OwnerIsolation(t *testing.T) {
	db := newMyFilesTestDB(t)
	svc := &Service{repo: NewGormRepository(db)}

	userA := uuid.New()
	userB := uuid.New()
	projA := uuid.New()
	projB := uuid.New()

	insertProject(t, db, projA, "Project-A")
	insertProject(t, db, projB, "Project-B")

	now := time.Now()
	fileA1 := uuid.New()
	fileA2 := uuid.New()
	fileB1 := uuid.New()

	insertSpaceFile(t, db, fileA1, projA, userA, models.SpaceFileKindMarkdown, now)
	insertSpaceFile(t, db, fileA2, projA, userA, models.SpaceFileKindMarkdown, now.Add(-time.Minute))
	insertSpaceFile(t, db, fileB1, projB, userB, models.SpaceFileKindMarkdown, now)

	// 用户 A 只能看到自己的两条
	resA, err := svc.ListMyFiles(context.Background(), userA, ListMyFilesParams{
		Kinds:    []string{models.SpaceFileKindMarkdown},
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("ListMyFiles userA: %v", err)
	}
	if resA.Total != 2 {
		t.Fatalf("userA total = %d, want 2", resA.Total)
	}
	for _, item := range resA.Items {
		if item.ID == fileB1.String() {
			t.Fatal("userA result contains userB file — owner isolation broken")
		}
	}

	// 用户 B 只能看到自己的一条
	resB, err := svc.ListMyFiles(context.Background(), userB, ListMyFilesParams{
		Kinds:    []string{models.SpaceFileKindMarkdown},
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("ListMyFiles userB: %v", err)
	}
	if resB.Total != 1 {
		t.Fatalf("userB total = %d, want 1", resB.Total)
	}
	if resB.Items[0].ID != fileB1.String() {
		t.Fatalf("userB item id = %s, want %s", resB.Items[0].ID, fileB1)
	}
}

func TestListMyFiles_KindFilter(t *testing.T) {
	db := newMyFilesTestDB(t)
	svc := &Service{repo: NewGormRepository(db)}

	user := uuid.New()
	proj := uuid.New()
	insertProject(t, db, proj, "Project-X")

	now := time.Now()
	mdFile := uuid.New()
	gvFile := uuid.New()
	drFile := uuid.New()

	insertSpaceFile(t, db, mdFile, proj, user, models.SpaceFileKindMarkdown, now)
	insertSpaceFile(t, db, gvFile, proj, user, models.SpaceFileKindGraphviz, now)
	insertSpaceFile(t, db, drFile, proj, user, models.SpaceFileKindDrawio, now)

	// kind=markdown → 只回 markdown
	resMd, err := svc.ListMyFiles(context.Background(), user, ListMyFilesParams{
		Kinds:    []string{models.SpaceFileKindMarkdown},
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("markdown filter: %v", err)
	}
	if resMd.Total != 1 {
		t.Fatalf("markdown total = %d, want 1", resMd.Total)
	}
	if resMd.Items[0].FileKind != models.SpaceFileKindMarkdown {
		t.Fatalf("file_kind = %q, want markdown", resMd.Items[0].FileKind)
	}

	// kind=graphviz,drawio → 回 2 条图文件
	resDiag, err := svc.ListMyFiles(context.Background(), user, ListMyFilesParams{
		Kinds:    []string{models.SpaceFileKindGraphviz, models.SpaceFileKindDrawio},
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("diagram filter: %v", err)
	}
	if resDiag.Total != 2 {
		t.Fatalf("diagram total = %d, want 2", resDiag.Total)
	}

	// 不传 kinds → 回全部 3 条
	resAll, err := svc.ListMyFiles(context.Background(), user, ListMyFilesParams{
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("no filter: %v", err)
	}
	if resAll.Total != 3 {
		t.Fatalf("all total = %d, want 3", resAll.Total)
	}
}

func TestListMyFiles_CrossProject(t *testing.T) {
	db := newMyFilesTestDB(t)
	svc := &Service{repo: NewGormRepository(db)}

	user := uuid.New()
	proj1 := uuid.New()
	proj2 := uuid.New()
	insertProject(t, db, proj1, "Repo-Alpha")
	insertProject(t, db, proj2, "Repo-Beta")

	now := time.Now()
	f1 := uuid.New()
	f2 := uuid.New()
	insertSpaceFile(t, db, f1, proj1, user, models.SpaceFileKindMarkdown, now)
	insertSpaceFile(t, db, f2, proj2, user, models.SpaceFileKindMarkdown, now.Add(-time.Hour))

	res, err := svc.ListMyFiles(context.Background(), user, ListMyFilesParams{
		Kinds:    []string{models.SpaceFileKindMarkdown},
		Page:     1,
		PageSize: 20,
	})
	if err != nil {
		t.Fatalf("cross-project: %v", err)
	}
	if res.Total != 2 {
		t.Fatalf("cross-project total = %d, want 2", res.Total)
	}

	// 验证两条来自不同 project_id
	seen := map[string]bool{}
	for _, item := range res.Items {
		seen[item.ProjectID] = true
	}
	if len(seen) != 2 {
		t.Fatalf("expected files from 2 projects, got project IDs: %v", seen)
	}

	// 验证 project_name 已填充（JOIN 正常工作）
	for _, item := range res.Items {
		if item.ProjectName == "" {
			t.Fatalf("project_name is empty for item %s", item.ID)
		}
	}

	// 验证按 updated_at 倒序（f1 更新，应排第一）
	if res.Items[0].ID != f1.String() {
		t.Fatalf("first item = %s, want newer file %s", res.Items[0].ID, f1)
	}
}

func TestListMyFiles_SoftDeletedExcluded(t *testing.T) {
	db := newMyFilesTestDB(t)
	svc := &Service{repo: NewGormRepository(db)}

	user := uuid.New()
	proj := uuid.New()
	insertProject(t, db, proj, "Project-D")

	now := time.Now()
	live := uuid.New()
	dead := uuid.New()
	insertSpaceFile(t, db, live, proj, user, models.SpaceFileKindMarkdown, now)
	insertSpaceFile(t, db, dead, proj, user, models.SpaceFileKindMarkdown, now)

	// soft-delete dead
	if err := db.Exec(`UPDATE project_space_items SET deleted_at = ? WHERE id = ?`, now, dead.String()).Error; err != nil {
		t.Fatalf("soft-delete: %v", err)
	}

	res, err := svc.ListMyFiles(context.Background(), user, ListMyFilesParams{Page: 1, PageSize: 20})
	if err != nil {
		t.Fatalf("soft-delete test: %v", err)
	}
	if res.Total != 1 {
		t.Fatalf("total = %d, want 1 (soft-deleted must be excluded)", res.Total)
	}
	if res.Items[0].ID == dead.String() {
		t.Fatal("soft-deleted item appeared in result")
	}
}
