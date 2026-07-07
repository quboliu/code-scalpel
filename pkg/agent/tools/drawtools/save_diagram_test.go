package drawtools

import (
	"context"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

// newDiagramTestDB builds an in-memory sqlite DB with just the diagram_sets /
// diagram_tags tables the diagramset.Service Create path touches. Mirrors the
// (unexported) harness in pkg/api/diagramset/service_test.go so the tool test
// exercises the real Service + real CreateDiagramSetRequest shape.
func newDiagramTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("diagram_generate_uuid", func(tx *gorm.DB) {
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
			ir text,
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
			published_version_id text,
			visibility text not null default 'private',
			forked_from_id text,
			bound_diagram_template_version_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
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

func TestSaveDiagramCreatesBucketDraft(t *testing.T) {
	db := newDiagramTestDB(t)
	svc := diagramset.NewService(diagramset.NewGormRepository(db))
	tool := &SaveDiagramTool{Service: svc}

	userID := uuid.New()
	args := map[string]any{
		"name":        "登录时序图",
		"engine":      "mermaid",
		"source":      "sequenceDiagram\nA->>B: hi",
		"ir":          `{"type":"flowchart","nodes":[{"id":"a","label":"A","shape":"process"}],"edges":[]}`,
		"description": "Cody 生成",
	}

	if err := tool.Validate(args); err != nil {
		t.Fatalf("Validate: %v", err)
	}

	ctx := agent.WithActorUserID(context.Background(), userID)
	out, err := tool.Execute(ctx, args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}

	res, ok := out.(map[string]any)
	if !ok {
		t.Fatalf("output type = %T, want map", out)
	}
	idStr, _ := res["id"].(string)
	id, err := uuid.Parse(idStr)
	if err != nil {
		t.Fatalf("returned id %q not a uuid: %v", idStr, err)
	}

	// Assert the persisted row is a Bucket draft: owner=userID, no project
	// binding, unpublished, with name/engine/source intact.
	var row models.DiagramSet
	if err := db.First(&row, "id = ?", id).Error; err != nil {
		t.Fatalf("load saved row: %v", err)
	}
	if row.OwnerID != userID {
		t.Fatalf("owner_id = %v, want %s", row.OwnerID, userID)
	}
	if row.Status != "draft" {
		t.Fatalf("status = %q, want draft", row.Status)
	}
	if row.PublishedVersionID != nil {
		t.Fatalf("published_version_id = %v, want nil (unpublished)", *row.PublishedVersionID)
	}
	if row.SourceKind != models.DiagramSourceAIGenerated {
		t.Fatalf("source_kind = %s, want ai_generated", row.SourceKind)
	}
	if row.Name != "登录时序图" || row.Engine != "mermaid" || row.Source != "sequenceDiagram\nA->>B: hi" {
		t.Fatalf("row content mismatch: name=%q engine=%q source=%q", row.Name, row.Engine, row.Source)
	}
	if row.IR == nil || !strings.Contains(*row.IR, `"nodes"`) {
		t.Fatalf("row ir = %v, want persisted JSON", row.IR)
	}
	// Bucket = no codeset/project binding. The Create path never sets these.
	if row.CategoryID != nil {
		t.Fatalf("category_id = %v, want nil (no binding)", row.CategoryID)
	}
	if row.BoundDiagramTemplateVersionID != nil {
		t.Fatalf("bound_diagram_template_version_id = %v, want nil", row.BoundDiagramTemplateVersionID)
	}
	if msg, _ := res["message"].(string); msg == "" {
		t.Fatalf("message empty, want human-readable confirmation")
	}
}

func TestSaveDiagramRejectsMissingActor(t *testing.T) {
	db := newDiagramTestDB(t)
	svc := diagramset.NewService(diagramset.NewGormRepository(db))
	tool := &SaveDiagramTool{Service: svc}

	args := map[string]any{
		"name":   "无主图",
		"engine": "mermaid",
		"source": "flowchart TD\nA-->B",
	}

	// No actor in ctx → must fail closed and write nothing.
	if _, err := tool.Execute(context.Background(), args); err == nil {
		t.Fatal("Execute without actor: want error, got nil")
	}
	var count int64
	if err := db.Model(&models.DiagramSet{}).Count(&count).Error; err != nil {
		t.Fatalf("count: %v", err)
	}
	if count != 0 {
		t.Fatalf("rows written = %d, want 0 (fail-closed)", count)
	}
}

func TestSaveDiagramValidate(t *testing.T) {
	tool := &SaveDiagramTool{Service: &diagramset.Service{}}
	cases := []struct {
		name    string
		args    map[string]any
		wantErr bool
	}{
		{"ok", map[string]any{"name": "x", "engine": "mermaid", "source": "a"}, false},
		{"missing name", map[string]any{"engine": "mermaid", "source": "a"}, true},
		{"missing source", map[string]any{"name": "x", "engine": "mermaid"}, true},
		{"bad engine", map[string]any{"name": "x", "engine": "sql", "source": "a"}, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := tool.Validate(c.args)
			if (err != nil) != c.wantErr {
				t.Fatalf("Validate(%v) err=%v wantErr=%v", c.args, err, c.wantErr)
			}
		})
	}
}
