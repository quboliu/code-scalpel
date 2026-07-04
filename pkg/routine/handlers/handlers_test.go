package handlers

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

func TestLexiconRefreshRerunsLatestProjectLexiconTrack(t *testing.T) {
	db := newHandlerTestDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	runID := uuid.New()
	if err := db.Create(&models.ArtifactRun{
		ID:              runID,
		ProjectID:       projectID,
		AnalysisVersion: "analysis-latest",
		Track:           models.ArtifactTrackLexicon,
		Status:          models.ArtifactRunStatusSucceeded,
		ArtifactMeta:    `{}`,
		CreatedAt:       time.Now().UTC(),
		UpdatedAt:       time.Now().UTC(),
	}).Error; err != nil {
		t.Fatalf("seed artifact run: %v", err)
	}

	summary, err := (&LexiconRefresh{}).Run(ctx, routine.HandlerDeps{DB: db}, routine.HandlerInput{
		OwnerID: uuid.New(),
		Params:  map[string]any{"project_id": projectID.String()},
	})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if !strings.Contains(summary, "1/1") {
		t.Fatalf("summary = %q, want dispatched count", summary)
	}

	var updated models.ArtifactRun
	if err := db.First(&updated, "id = ?", runID).Error; err != nil {
		t.Fatalf("load run: %v", err)
	}
	if updated.Status != models.ArtifactRunStatusPending || updated.JobID == nil {
		t.Fatalf("run not reset for rerun: %+v", updated)
	}
	var jobs int64
	if err := db.Model(&models.Job{}).Where("job_type = ?", models.JobTypeArtifactLexicon).Count(&jobs).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if jobs != 1 {
		t.Fatalf("jobs = %d, want 1", jobs)
	}
}

func TestHealthDigestSummarizesRecentArtifactRoutineAndHookCounts(t *testing.T) {
	db := newHandlerTestDB(t)
	now := time.Now().UTC()
	projectID := uuid.New()
	if err := db.Create(&models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis",
		Track:           models.ArtifactTrackEnrich,
		Status:          models.ArtifactRunStatusSucceeded,
		ArtifactMeta:    `{}`,
		CreatedAt:       now,
		UpdatedAt:       now,
	}).Error; err != nil {
		t.Fatalf("seed artifact: %v", err)
	}
	if err := db.Create(&models.RoutineRun{
		ID:        uuid.New(),
		RoutineID: uuid.New(),
		UserID:    uuid.New(),
		Trigger:   models.RoutineTriggerManual,
		Status:    models.RoutineRunFailed,
		CreatedAt: now,
	}).Error; err != nil {
		t.Fatalf("seed routine run: %v", err)
	}
	if err := db.Create(&models.Job{
		ID:        uuid.New(),
		ProjectID: projectID,
		Status:    models.JobStatusFailed,
		JobType:   models.JobTypeHookExecute,
		Priority:  models.PriorityHookExecute,
		Language:  "system",
		CreatedAt: now,
		UpdatedAt: now,
	}).Error; err != nil {
		t.Fatalf("seed hook job: %v", err)
	}

	summary, err := (&HealthDigest{}).Run(context.Background(), routine.HandlerDeps{DB: db}, routine.HandlerInput{
		OwnerID: uuid.New(),
		Params:  map[string]any{"window_hours": 24},
	})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	for _, want := range []string{"artifact_runs", "succeeded：1", "routine_runs", "failed：1", "hook.execute jobs"} {
		if !strings.Contains(summary, want) {
			t.Fatalf("summary missing %q:\n%s", want, summary)
		}
	}
}

func newHandlerTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	ordered := []string{"jobs", "artifact_runs", "routine_runs"}
	ddls := map[string]string{
		"jobs":          `CREATE TABLE jobs (id text PRIMARY KEY, project_id text NOT NULL, status text NOT NULL, job_type text NOT NULL, priority integer NOT NULL DEFAULT 5, queue_lane text NOT NULL DEFAULT 'interactive', available_at datetime, max_attempts integer NOT NULL DEFAULT 0, error_class text NOT NULL DEFAULT 'unknown', worker_id text, language text NOT NULL, commit_hash text, analyzer_version text, progress integer DEFAULT 0, options text, error_message text, attempts integer DEFAULT 0, locked_at datetime, started_at datetime, completed_at datetime, created_at datetime, updated_at datetime)`,
		"artifact_runs": `CREATE TABLE artifact_runs (id text PRIMARY KEY, project_id text NOT NULL, analysis_version text NOT NULL, track text NOT NULL, status text NOT NULL, job_id text, attempt integer NOT NULL DEFAULT 0, error_message text, space_item_id text, lexicon_term_count integer NOT NULL DEFAULT 0, artifact_meta text NOT NULL DEFAULT '{}', started_at datetime, finished_at datetime, created_at datetime, updated_at datetime)`,
		"routine_runs":  `CREATE TABLE routine_runs (id text PRIMARY KEY, routine_id text NOT NULL, user_id text NOT NULL, trigger text NOT NULL, status text NOT NULL, session_id text, job_id text, started_at datetime, completed_at datetime, duration_ms integer DEFAULT 0, error_message text, output_summary text, created_at datetime)`,
	}
	for _, name := range ordered {
		if err := db.Exec(ddls[name]).Error; err != nil {
			t.Fatalf("create %s: %v", name, err)
		}
	}
	if err := db.Exec(`CREATE UNIQUE INDEX uq_artifact_runs_identity ON artifact_runs(project_id, analysis_version, track)`).Error; err != nil {
		t.Fatalf("create artifact unique index: %v", err)
	}
	return db
}
