package agent

import (
	"context"
	"fmt"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// trackingMiddleware records calls for testing.
type trackingMiddleware struct {
	beforeCalls []string
	afterCalls  []string
	blockTool   string // If set, Before returns error for this tool
}

func (m *trackingMiddleware) Before(_ context.Context, toolName string, _ map[string]any) error {
	m.beforeCalls = append(m.beforeCalls, toolName)
	if m.blockTool == toolName {
		return fmt.Errorf("tool %s blocked by middleware", toolName)
	}
	return nil
}

func (m *trackingMiddleware) After(_ context.Context, toolName string, _ map[string]any, result any, err error) (any, error) {
	m.afterCalls = append(m.afterCalls, toolName)
	return result, err
}

// simpleTool implements Tool for testing dispatcher.
type simpleTool struct {
	name   string
	result any
	err    error
}

func (t *simpleTool) Name() string                    { return t.name }
func (t *simpleTool) Description() string             { return "test tool" }
func (t *simpleTool) Parameters() []ToolParam         { return nil }
func (t *simpleTool) IsReadOnly() bool                { return true }
func (t *simpleTool) IsConcurrencySafe() bool         { return true }
func (t *simpleTool) Category() ToolCategory          { return ToolCategoryMeta }
func (t *simpleTool) Validate(_ map[string]any) error { return nil }
func (t *simpleTool) Execute(_ context.Context, _ map[string]any) (any, error) {
	return t.result, t.err
}

func TestToolDispatcher_BasicDispatch(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "test_tool", result: "ok"})

	dispatcher := NewToolDispatcher(registry)
	result, err := dispatcher.Dispatch(context.Background(), "test_tool", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result != "ok" {
		t.Errorf("expected result=ok, got %v", result)
	}
}

func TestToolDispatcher_UnknownTool(t *testing.T) {
	registry := NewToolRegistry()
	dispatcher := NewToolDispatcher(registry)

	_, err := dispatcher.Dispatch(context.Background(), "nonexistent", nil)
	if err == nil {
		t.Fatal("expected error for unknown tool")
	}
}

func TestToolDispatcher_MiddlewareChain(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "my_tool", result: "data"})

	mw1 := &trackingMiddleware{}
	mw2 := &trackingMiddleware{}

	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw1)
	dispatcher.Use(mw2)

	result, err := dispatcher.Dispatch(context.Background(), "my_tool", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result != "data" {
		t.Errorf("expected result=data, got %v", result)
	}

	// Both middlewares should have been called
	if len(mw1.beforeCalls) != 1 || mw1.beforeCalls[0] != "my_tool" {
		t.Errorf("mw1 before not called correctly: %v", mw1.beforeCalls)
	}
	if len(mw2.beforeCalls) != 1 || mw2.beforeCalls[0] != "my_tool" {
		t.Errorf("mw2 before not called correctly: %v", mw2.beforeCalls)
	}
	// After hooks run in reverse order
	if len(mw1.afterCalls) != 1 || len(mw2.afterCalls) != 1 {
		t.Errorf("after hooks not called: mw1=%v mw2=%v", mw1.afterCalls, mw2.afterCalls)
	}
}

func TestToolDispatcher_MiddlewareBlocks(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "blocked_tool", result: "should not reach"})

	mw := &trackingMiddleware{blockTool: "blocked_tool"}
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw)

	_, err := dispatcher.Dispatch(context.Background(), "blocked_tool", nil)
	if err == nil {
		t.Fatal("expected error from blocking middleware")
	}
}

func TestToolDispatcher_ToolError(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "failing_tool", err: fmt.Errorf("db connection failed")})

	mw := &trackingMiddleware{}
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw)

	_, err := dispatcher.Dispatch(context.Background(), "failing_tool", nil)
	if err == nil {
		t.Fatal("expected tool error")
	}
	// After hook should still be called even on error
	if len(mw.afterCalls) != 1 {
		t.Errorf("after hook should be called on error: %v", mw.afterCalls)
	}
}

func newProjectAccessMiddlewareDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.Exec(`
CREATE TABLE projects (
	id text PRIMARY KEY,
	owner_id text NOT NULL,
	visibility text NOT NULL,
	deleted_at datetime
)`).Error; err != nil {
		t.Fatalf("create projects table: %v", err)
	}
	return db
}

func insertProjectAccessProject(t *testing.T, db *gorm.DB, id, owner uuid.UUID, visibility models.Visibility) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO projects (id, owner_id, visibility, deleted_at) VALUES (?, ?, ?, NULL)`,
		id.String(), owner.String(), string(visibility),
	).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
}

func TestProjectAccessMiddlewareEnforcesReadableProject(t *testing.T) {
	db := newProjectAccessMiddlewareDB(t)
	actor := uuid.New()
	other := uuid.New()
	ownProject := uuid.New()
	foreignPrivate := uuid.New()
	foreignPublic := uuid.New()
	insertProjectAccessProject(t, db, ownProject, actor, models.VisibilityPrivate)
	insertProjectAccessProject(t, db, foreignPrivate, other, models.VisibilityPrivate)
	insertProjectAccessProject(t, db, foreignPublic, other, models.VisibilityPublic)

	mw := &ProjectAccessMiddleware{DB: db}
	ctx := WithActorUserID(context.Background(), actor)
	if err := mw.Before(ctx, "any_tool", map[string]any{"project_id": ownProject.String()}); err != nil {
		t.Fatalf("own project should pass: %v", err)
	}
	if err := mw.Before(ctx, "any_tool", map[string]any{"project_id": foreignPublic.String()}); err != nil {
		t.Fatalf("public project should pass: %v", err)
	}
	if err := mw.Before(ctx, "any_tool", map[string]any{"project_id": foreignPrivate.String()}); err == nil {
		t.Fatal("expected foreign private project to be denied")
	}
}

func TestProjectAccessMiddlewareFailsClosedWithoutActor(t *testing.T) {
	db := newProjectAccessMiddlewareDB(t)
	projectID := uuid.New()
	insertProjectAccessProject(t, db, projectID, uuid.New(), models.VisibilityPrivate)

	mw := &ProjectAccessMiddleware{DB: db}
	if err := mw.Before(context.Background(), "any_tool", map[string]any{"project_id": projectID.String()}); err == nil {
		t.Fatal("expected missing actor to be denied")
	}
}

func TestProjectAccessMiddlewareIgnoresToolsWithoutProjectID(t *testing.T) {
	mw := &ProjectAccessMiddleware{}
	if err := mw.Before(context.Background(), "global_tool", map[string]any{"query": "status"}); err != nil {
		t.Fatalf("tool without project_id should not be checked: %v", err)
	}
}
