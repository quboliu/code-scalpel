package project

import (
	"context"
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeSourceImporter struct {
	err       error
	calls     int
	projectID uuid.UUID
	sourceURL string
}

func (f *fakeSourceImporter) ImportSource(_ context.Context, projectID uuid.UUID, sourceURL string) error {
	f.calls++
	f.projectID = projectID
	f.sourceURL = sourceURL
	return f.err
}

func TestCreateGitURLProjectImportsSourceArchive(t *testing.T) {
	db := newProjectServiceTestDB(t)
	ownerID := uuid.New()
	importer := &fakeSourceImporter{}
	svc := NewService(db, importer)

	project, err := svc.CreateWithContext(context.Background(), ownerID, CreateProjectRequest{
		Name:       "gin",
		Visibility: "private",
		SourceType: "git_url",
		SourceURL:  " https://github.com/gin-gonic/gin ",
		Language:   "go",
	})
	if err != nil {
		t.Fatalf("CreateWithContext returned error: %v", err)
	}

	if importer.calls != 1 {
		t.Fatalf("import calls = %d, want 1", importer.calls)
	}
	if importer.projectID != project.ID {
		t.Fatalf("import projectID = %s, want %s", importer.projectID, project.ID)
	}
	if importer.sourceURL != "https://github.com/gin-gonic/gin" {
		t.Fatalf("import sourceURL = %q, want trimmed GitHub URL", importer.sourceURL)
	}
	if project.SourceType != models.SourceTypeGitURL {
		t.Fatalf("source type = %q, want git_url", project.SourceType)
	}
	if project.SourceURL != "https://github.com/gin-gonic/gin" {
		t.Fatalf("project source URL = %q, want trimmed GitHub URL", project.SourceURL)
	}
}

func TestCreateGitURLProjectRequiresSourceURL(t *testing.T) {
	db := newProjectServiceTestDB(t)
	svc := NewService(db, &fakeSourceImporter{})

	_, err := svc.CreateWithContext(context.Background(), uuid.New(), CreateProjectRequest{
		Name:       "missing-source",
		Visibility: "private",
		SourceType: "git_url",
		Language:   "go",
	})
	if !errors.Is(err, ErrSourceURLRequired) {
		t.Fatalf("CreateWithContext error = %v, want ErrSourceURLRequired", err)
	}
}

func TestCreateGitURLProjectDeletesVisibleRowWhenImportFails(t *testing.T) {
	db := newProjectServiceTestDB(t)
	importer := &fakeSourceImporter{err: errors.New("download failed")}
	svc := NewService(db, importer)

	_, err := svc.CreateWithContext(context.Background(), uuid.New(), CreateProjectRequest{
		Name:       "bad-source",
		Visibility: "private",
		SourceType: "git_url",
		SourceURL:  "https://github.com/owner/missing",
		Language:   "go",
	})
	var importErr *SourceImportError
	if !errors.As(err, &importErr) {
		t.Fatalf("CreateWithContext error = %v, want SourceImportError", err)
	}

	var count int64
	if err := db.Model(&models.Project{}).Count(&count).Error; err != nil {
		t.Fatalf("count projects: %v", err)
	}
	if count != 0 {
		t.Fatalf("visible project count = %d, want 0", count)
	}
}

func newProjectServiceTestDB(t *testing.T) *gorm.DB {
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
	db.Callback().Create().Before("gorm:create").Register("project_service_generate_uuid", func(tx *gorm.DB) {
		if project, ok := tx.Statement.Dest.(*models.Project); ok && project.ID == uuid.Nil {
			project.ID = uuid.New()
			tx.Statement.SetColumn("ID", project.ID)
		}
	})
	mustExecProjectService(t, db, `CREATE TABLE projects (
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
	return db
}

func mustExecProjectService(t *testing.T, db *gorm.DB, sql string) {
	t.Helper()
	if err := db.Exec(sql).Error; err != nil {
		t.Fatalf("exec sql: %v", err)
	}
}
