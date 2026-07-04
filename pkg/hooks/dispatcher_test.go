package hooks

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

func TestDispatcherMatchesFilterAndRateLimits(t *testing.T) {
	db := openHookTestDB(t)
	owner := uuid.New()
	projectID := uuid.New()
	scriptID := uuid.New()
	seedHookUserProjectScript(t, db, owner, projectID, scriptID)

	filter, _ := json.Marshal(map[string]any{"project_id": projectID.String(), "track": "lexicon"})
	hook := models.Hook{
		ID: uuid.New(), OwnerID: owner, EventType: events.TypeArtifactTrackFinished,
		Filter: string(filter), Target: models.HookTargetScript, TargetID: scriptID, Enabled: true,
	}
	if err := db.Create(&hook).Error; err != nil {
		t.Fatalf("create hook: %v", err)
	}

	dispatcher := NewDispatcher(db, DispatcherConfig{MinTriggerInterval: time.Hour, MaxHooksPerOwnerPerEvent: 1})
	event := events.Event{
		ID: 1, Type: events.TypeArtifactTrackFinished,
		Payload: map[string]any{"project_id": projectID.String(), "track": "lexicon"},
	}
	if err := dispatcher.HandleEvents(context.Background(), []events.Event{event}); err != nil {
		t.Fatalf("dispatch: %v", err)
	}
	if err := dispatcher.HandleEvents(context.Background(), []events.Event{event}); err != nil {
		t.Fatalf("dispatch rate-limited: %v", err)
	}
	var jobs int64
	if err := db.Model(&models.Job{}).Where("job_type = ?", models.JobTypeHookExecute).Count(&jobs).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if jobs != 1 {
		t.Fatalf("hook jobs = %d, want 1", jobs)
	}
}

func openHookTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:hooks?mode=memory&cache=shared"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE users (id text primary key, email text, password_hash text, display_name text, created_at datetime, updated_at datetime, deleted_at datetime)`,
		`CREATE TABLE projects (id text primary key, owner_id text not null, name text, description text, visibility text, source_type text, source_url text, language text, created_at datetime, updated_at datetime, deleted_at datetime)`,
		`CREATE TABLE scripts (id text primary key, owner_id text not null, name text, description text, visibility text, forked_from_id text, recipe text, enabled bool, created_at datetime, updated_at datetime)`,
		`CREATE TABLE hooks (id text primary key, owner_id text not null, event_type text, filter text, target text, target_id text, enabled bool, last_triggered_at datetime, created_at datetime, updated_at datetime)`,
		`CREATE TABLE jobs (id text primary key, project_id text not null, status text, job_type text, priority integer, queue_lane text not null default 'interactive', available_at datetime, max_attempts integer not null default 0, error_class text not null default 'unknown', worker_id text, language text, commit_hash text, analyzer_version text, progress integer, options text, error_message text, attempts integer, locked_at datetime, started_at datetime, completed_at datetime, created_at datetime, updated_at datetime)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("exec %q: %v", stmt, err)
		}
	}
	return db
}

func seedHookUserProjectScript(t *testing.T, db *gorm.DB, owner, projectID, scriptID uuid.UUID) {
	t.Helper()
	if err := db.Create(&models.User{ID: owner, Email: owner.String() + "@example.test", PasswordHash: "x", DisplayName: "owner"}).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	if err := db.Create(&models.Project{ID: projectID, OwnerID: owner, Name: "p", SourceType: models.SourceTypeGitURL}).Error; err != nil {
		t.Fatalf("create project: %v", err)
	}
	if err := db.Create(&models.Script{
		ID: scriptID, OwnerID: owner, Name: "s", Visibility: models.ScriptVisibilityPrivate,
		Recipe: `{"steps":[{"action":"notify","params":{"summary":"ok"}}]}`, Enabled: true,
	}).Error; err != nil {
		t.Fatalf("create script: %v", err)
	}
}
