package diagramset

import (
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCreateSetsOwnerID(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "用户流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, userID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if diagram.SourceKind != models.DiagramSourceUser {
		t.Fatalf("source_kind = %s, want user", diagram.SourceKind)
	}
	if diagram.OwnerID == nil || *diagram.OwnerID != userID {
		t.Fatalf("owner_id = %v, want %s", diagram.OwnerID, userID)
	}
}

func TestCreateAIGeneratedSetsSourceKindAndOwnerID(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

	diagram, err := svc.CreateAIGenerated(CreateDiagramSetRequest{
		Name:   "AI 流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, userID)
	if err != nil {
		t.Fatalf("CreateAIGenerated: %v", err)
	}
	if diagram.SourceKind != models.DiagramSourceAIGenerated {
		t.Fatalf("source_kind = %s, want ai_generated", diagram.SourceKind)
	}
	if diagram.OwnerID == nil || *diagram.OwnerID != userID {
		t.Fatalf("owner_id = %v, want %s", diagram.OwnerID, userID)
	}
}

func newDiagramSetServiceTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("diagramset_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			summary text,
			slug text,
			status text,
			owner_id text,
			category_id text,
			latest_version_no integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_tags (
			diagram_id text not null,
			namespace text not null,
			tag text not null,
			weight real,
			locked boolean,
			primary key (diagram_id, namespace, tag)
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}
