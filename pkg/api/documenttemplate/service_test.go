package documenttemplate

import (
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCreateVersionSetDefaultAndArchive(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

	template, versions, err := svc.Create(userID, CreateTemplateRequest{
		Name:         "PRD",
		Slug:         "prd",
		BodyMarkdown: "# {{ title }}",
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if template.OwnerID == nil || *template.OwnerID != userID || len(versions) != 1 {
		t.Fatalf("unexpected template: %+v versions=%+v", template, versions)
	}
	template, versions, err = svc.CreateVersion(userID, template.ID, CreateVersionRequest{
		BodyMarkdown: "# v2",
		SetDefault:   true,
	})
	if err != nil {
		t.Fatalf("CreateVersion: %v", err)
	}
	if len(versions) != 2 || template.DefaultVersionID == nil || *template.DefaultVersionID != versions[0].ID {
		t.Fatalf("default version not updated: template=%+v versions=%+v", template, versions)
	}
	if err := svc.Archive(userID, template.ID); err != nil {
		t.Fatalf("Archive: %v", err)
	}
	_, _, err = svc.Get(userID, template.ID)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("Get archived err = %v, want ErrNotFound", err)
	}
}

func TestSystemTemplateIsReadOnly(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	template := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "system-prd",
		Name:       "System PRD",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilitySystem,
		Status:     models.DocumentTemplateStatusActive,
	}
	if err := db.Create(&template).Error; err != nil {
		t.Fatalf("create system template: %v", err)
	}
	_, _, err := NewService(db).Update(userID, template.ID, UpdateTemplateRequest{Name: stringPtr("new")})
	if !errors.Is(err, ErrSystemReadOnly) {
		t.Fatalf("Update system err = %v, want ErrSystemReadOnly", err)
	}
}

func newTemplateTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+uuid.NewString()+"?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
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
			variables_schema text not null,
			diagram_slots text not null,
			sample_context text not null,
			status text not null,
			created_by text,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}

func stringPtr(value string) *string {
	return &value
}
