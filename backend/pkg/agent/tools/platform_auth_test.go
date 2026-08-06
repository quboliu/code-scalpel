package tools

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func newPlatformToolTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	mustExecPlatform(t, db, `
CREATE TABLE projects (
	id text PRIMARY KEY,
	owner_id text NOT NULL,
	name text NOT NULL,
	description text,
	visibility text NOT NULL,
	language text,
	created_at datetime,
	updated_at datetime,
	deleted_at datetime
)`)
	mustExecPlatform(t, db, `
CREATE TABLE jobs (
	id text PRIMARY KEY,
	project_id text NOT NULL,
	status text NOT NULL,
	job_type text NOT NULL DEFAULT 'code_analysis',
	priority integer NOT NULL DEFAULT 5,
	queue_lane text NOT NULL DEFAULT 'interactive',
	available_at datetime,
	max_attempts integer NOT NULL DEFAULT 0,
	error_class text NOT NULL DEFAULT 'unknown',
	worker_id text,
	language text,
	commit_hash text,
	analyzer_version text,
	progress integer,
	options text,
	error_message text,
	attempts integer,
	locked_at datetime,
	started_at datetime,
	completed_at datetime,
	created_at datetime
)`)
	return db
}

func mustExecPlatform(t *testing.T, db *gorm.DB, sql string, args ...any) {
	t.Helper()
	if err := db.Exec(sql, args...).Error; err != nil {
		t.Fatalf("exec sql: %v", err)
	}
}

func insertPlatformProject(t *testing.T, db *gorm.DB, id, owner uuid.UUID, name string, visibility models.Visibility, createdAt time.Time) {
	t.Helper()
	mustExecPlatform(t, db,
		`INSERT INTO projects (id, owner_id, name, description, visibility, language, created_at, updated_at, deleted_at)
		 VALUES (?, ?, ?, '', ?, 'go', ?, ?, NULL)`,
		id.String(), owner.String(), name, string(visibility), createdAt, createdAt)
}

func platformProjectNames(t *testing.T, got any) []string {
	t.Helper()
	raw, err := json.Marshal(got)
	if err != nil {
		t.Fatalf("marshal result: %v", err)
	}
	var rows []struct {
		Name string `json:"name"`
	}
	if err := json.Unmarshal(raw, &rows); err != nil {
		t.Fatalf("unmarshal projects: %v", err)
	}
	names := make([]string, 0, len(rows))
	for _, row := range rows {
		names = append(names, row.Name)
	}
	return names
}

func TestListProjectsToolOwnerScoped(t *testing.T) {
	db := newPlatformToolTestDB(t)
	actor := uuid.New()
	other := uuid.New()
	now := time.Now().UTC()

	insertPlatformProject(t, db, uuid.New(), actor, "actor-owned", models.VisibilityPrivate, now)
	insertPlatformProject(t, db, uuid.New(), other, "other-private", models.VisibilityPrivate, now.Add(time.Minute))
	insertPlatformProject(t, db, uuid.New(), other, "other-public", models.VisibilityPublic, now.Add(2*time.Minute))

	got, err := (&ListProjectsTool{DB: db}).Execute(agent.WithActorUserID(context.Background(), actor), nil)
	if err != nil {
		t.Fatalf("list projects: %v", err)
	}
	names := platformProjectNames(t, got)
	if len(names) != 1 || names[0] != "actor-owned" {
		t.Fatalf("names = %v, want only actor-owned", names)
	}
}

func TestListProjectsToolRequiresActor(t *testing.T) {
	db := newPlatformToolTestDB(t)
	if _, err := (&ListProjectsTool{DB: db}).Execute(context.Background(), nil); err == nil {
		t.Fatal("expected missing actor to fail closed")
	}
}

func TestProjectSummaryAndSwitchEnforceReadableProject(t *testing.T) {
	db := newPlatformToolTestDB(t)
	actor := uuid.New()
	other := uuid.New()
	ownProject := uuid.New()
	privateProject := uuid.New()
	publicProject := uuid.New()
	now := time.Now().UTC()

	insertPlatformProject(t, db, ownProject, actor, "actor-owned", models.VisibilityPrivate, now)
	insertPlatformProject(t, db, privateProject, other, "other-private", models.VisibilityPrivate, now)
	insertPlatformProject(t, db, publicProject, other, "other-public", models.VisibilityPublic, now)
	mustExecPlatform(t, db, `INSERT INTO jobs (id, project_id, status, created_at) VALUES (?, ?, ?, ?)`,
		uuid.NewString(), ownProject.String(), string(models.JobStatusSuccess), now)

	ctx := agent.WithActorUserID(context.Background(), actor)
	if _, err := (&GetProjectSummaryTool{DB: db}).Execute(ctx, map[string]any{"project_id": ownProject.String()}); err != nil {
		t.Fatalf("own summary should be readable: %v", err)
	}
	if _, err := (&GetProjectSummaryTool{DB: db}).Execute(ctx, map[string]any{"project_id": publicProject.String()}); err != nil {
		t.Fatalf("public summary should be readable: %v", err)
	}
	if _, err := (&GetProjectSummaryTool{DB: db}).Execute(ctx, map[string]any{"project_id": privateProject.String()}); err == nil {
		t.Fatal("expected foreign private summary to be denied")
	}
	if _, err := (&SwitchProjectContextTool{DB: db}).Execute(ctx, map[string]any{"project_id": privateProject.String()}); err == nil {
		t.Fatal("expected foreign private switch to be denied")
	}
}
