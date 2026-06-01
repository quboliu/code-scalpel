package diagramset

import (
	"errors"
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

func TestAccessPolicyPreventsCrossUserIDOR(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(db)

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Owner only",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if _, err := svc.Get(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Get err = %v, want ErrNotFound", err)
	}

	nextName := "Hacked"
	if _, err := svc.Update(otherID, diagram.ID, UpdateDiagramSetRequest{Name: &nextName}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Update err = %v, want ErrNotFound", err)
	}

	if err := svc.Delete(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Delete err = %v, want ErrNotFound", err)
	}

	got, err := svc.Get(ownerID, diagram.ID)
	if err != nil {
		t.Fatalf("owner Get after denied operations: %v", err)
	}
	if got.Name != "Owner only" {
		t.Fatalf("name after denied update = %q, want original", got.Name)
	}
}

func TestAccessPolicyAllowsBuiltinReadForAnyUser(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	svc := NewService(db)
	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	if _, err := svc.Get(userA, builtin.ID); err != nil {
		t.Fatalf("userA Get builtin: %v", err)
	}
	if _, err := svc.Get(userB, builtin.ID); err != nil {
		t.Fatalf("userB Get builtin: %v", err)
	}
}

func TestAccessPolicyKeepsBuiltinReadOnlyForWrites(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(db)
	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	nextName := "Should not update"
	if _, err := svc.Update(userID, builtin.ID, UpdateDiagramSetRequest{Name: &nextName}); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Update err = %v, want ErrBuiltinReadOnly", err)
	}
	if err := svc.Delete(userID, builtin.ID); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Delete err = %v, want ErrBuiltinReadOnly", err)
	}
	if _, err := svc.EnqueueReindex(userID, builtin.ID); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin EnqueueReindex err = %v, want ErrBuiltinReadOnly", err)
	}
	if _, err := svc.CreateVersion(userID, builtin.ID, CreateDiagramSetVersionRequest{
		Title:        "v1",
		TemplateBody: "flowchart TD\nA-->B",
	}); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin CreateVersion err = %v, want ErrBuiltinReadOnly", err)
	}
}

func TestAccessPolicyAllowsOwnerReadUpdateDelete(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	svc := NewService(db)

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Owner editable",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if _, err := svc.Get(ownerID, diagram.ID); err != nil {
		t.Fatalf("owner Get: %v", err)
	}

	nextName := "Owner updated"
	updated, err := svc.Update(ownerID, diagram.ID, UpdateDiagramSetRequest{Name: &nextName})
	if err != nil {
		t.Fatalf("owner Update: %v", err)
	}
	if updated.Name != nextName {
		t.Fatalf("updated name = %q, want %q", updated.Name, nextName)
	}

	if err := svc.Delete(ownerID, diagram.ID); err != nil {
		t.Fatalf("owner Delete: %v", err)
	}
	if _, err := svc.Get(ownerID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("owner Get after Delete err = %v, want ErrNotFound", err)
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

func createDiagramSetForTest(t *testing.T, db *gorm.DB, row models.DiagramSet) models.DiagramSet {
	t.Helper()
	if err := db.Create(&row).Error; err != nil {
		t.Fatalf("create diagram set fixture: %v", err)
	}
	return row
}
