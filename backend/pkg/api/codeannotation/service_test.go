package codeannotation

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCodeAnnotationCRUDOwnerScoped(t *testing.T) {
	db := newCodeAnnotationTestDB(t)
	svc := NewService(NewGormRepository(db))
	ctx := context.Background()
	ownerID := uuid.New()
	projectID := uuid.New()
	insertCodeAnnotationProject(t, db, projectID, ownerID, models.VisibilityPrivate)

	created, err := svc.Create(ctx, projectID, ownerID, CreateRequest{
		FilePath:         " src/main.go ",
		StartLine:        12,
		EndLine:          14,
		SelectedTextHash: "sha256:abc",
		BodyMarkdown:     "  check this handler  ",
	})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if created.FilePath != "src/main.go" || created.StartLine != 12 || created.EndLine != 14 {
		t.Fatalf("anchor = %s:%d-%d, want normalized src/main.go:12-14", created.FilePath, created.StartLine, created.EndLine)
	}
	if created.Status != models.CodeAnnotationStatusOpen || created.BodyMarkdown != "check this handler" {
		t.Fatalf("created annotation = %#v, want open with trimmed body", created)
	}

	items, err := svc.List(ctx, projectID, ownerID, "src/main.go")
	if err != nil {
		t.Fatalf("List returned error: %v", err)
	}
	if len(items) != 1 || items[0].ID != created.ID {
		t.Fatalf("List returned %#v, want created annotation", items)
	}

	nextBody := "resolved after review"
	nextStatus := models.CodeAnnotationStatusResolved
	updated, err := svc.Update(ctx, projectID, ownerID, created.ID, UpdateRequest{
		BodyMarkdown: &nextBody,
		Status:       &nextStatus,
	})
	if err != nil {
		t.Fatalf("Update returned error: %v", err)
	}
	if updated.BodyMarkdown != nextBody || updated.Status != nextStatus || updated.UpdatedBy != ownerID {
		t.Fatalf("updated annotation = %#v, want new body/status/updater", updated)
	}

	if err := svc.Delete(ctx, projectID, ownerID, created.ID); err != nil {
		t.Fatalf("Delete returned error: %v", err)
	}
	items, err = svc.List(ctx, projectID, ownerID, "")
	if err != nil {
		t.Fatalf("List after delete returned error: %v", err)
	}
	if len(items) != 0 {
		t.Fatalf("List after delete len = %d, want 0", len(items))
	}
}

func TestCodeAnnotationRejectsNonOwnerEvenForPublicProject(t *testing.T) {
	db := newCodeAnnotationTestDB(t)
	svc := NewService(NewGormRepository(db))
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertCodeAnnotationProject(t, db, projectID, ownerID, models.VisibilityPublic)

	_, err := svc.List(context.Background(), projectID, otherID, "")
	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("List non-owner err = %v, want ErrNotAuthorized", err)
	}
	_, err = svc.Create(context.Background(), projectID, otherID, CreateRequest{
		FilePath:     "main.go",
		StartLine:    1,
		EndLine:      1,
		BodyMarkdown: "note",
	})
	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("Create non-owner err = %v, want ErrNotAuthorized", err)
	}
}

func TestCodeAnnotationValidation(t *testing.T) {
	db := newCodeAnnotationTestDB(t)
	svc := NewService(NewGormRepository(db))
	projectID := uuid.New()
	ownerID := uuid.New()
	insertCodeAnnotationProject(t, db, projectID, ownerID, models.VisibilityPrivate)

	cases := []CreateRequest{
		{FilePath: "../main.go", StartLine: 1, EndLine: 1, BodyMarkdown: "note"},
		{FilePath: "/main.go", StartLine: 1, EndLine: 1, BodyMarkdown: "note"},
		{FilePath: "main.go", StartLine: 4, EndLine: 3, BodyMarkdown: "note"},
		{FilePath: "main.go", StartLine: 1, EndLine: 1, BodyMarkdown: "   "},
	}
	for _, req := range cases {
		_, err := svc.Create(context.Background(), projectID, ownerID, req)
		if err == nil {
			t.Fatalf("Create(%#v) expected validation error", req)
		}
	}
}

func newCodeAnnotationTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	db.Callback().Create().Before("gorm:create").Register("code_annotation_test_uuid", func(tx *gorm.DB) {
		if annotation, ok := tx.Statement.Dest.(*models.CodeAnnotation); ok && annotation.ID == uuid.Nil {
			annotation.ID = uuid.New()
			tx.Statement.SetColumn("ID", annotation.ID)
		}
	})
	mustExecCodeAnnotationTest(t, db, `CREATE TABLE projects (
		id text primary key,
		owner_id text not null,
		name text not null,
		description text,
		visibility text not null default 'private',
		source_type text not null,
		source_url text,
		language text,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`)
	mustExecCodeAnnotationTest(t, db, `CREATE TABLE code_annotations (
		id text primary key,
		project_id text not null,
		file_path text not null,
		start_line integer not null,
		end_line integer not null,
		selected_text_hash text,
		body_markdown text not null,
		status text not null default 'open',
		created_by text not null,
		updated_by text not null,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`)
	return db
}

func mustExecCodeAnnotationTest(t *testing.T, db *gorm.DB, sql string) {
	t.Helper()
	if err := db.Exec(sql).Error; err != nil {
		t.Fatalf("exec sql: %v", err)
	}
}

func insertCodeAnnotationProject(t *testing.T, db *gorm.DB, projectID, ownerID uuid.UUID, visibility models.Visibility) {
	t.Helper()
	now := time.Now().UTC()
	if err := db.Exec(
		`INSERT INTO projects (id, owner_id, name, visibility, source_type, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		projectID.String(), ownerID.String(), "annotation-test", string(visibility), string(models.SourceTypeZipUpload), now, now,
	).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
}
