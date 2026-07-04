package worker

import (
	"context"
	"log/slog"
	"os"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	analyzerpkg "github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestTriggerDeepEnrichmentQueuesOneLowPriorityJob(t *testing.T) {
	db := newDeepEnrichmentTestDB(t)
	projectID := uuid.New()
	baseline := &models.Job{
		ID:         uuid.New(),
		ProjectID:  projectID,
		Status:     models.JobStatusSuccess,
		JobType:    models.JobTypeCodeAnalysis,
		Language:   analyzerpkg.LanguageRust,
		CommitHash: "source-sha",
	}
	w := &Worker{
		db:          db,
		engineFlags: analyzerpkg.EngineFlags{JoernEngine: true},
		logger:      slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelError})),
	}

	w.triggerDeepEnrichment(baseline)
	w.triggerDeepEnrichment(baseline)

	var jobs []models.Job
	if err := db.Where("project_id = ?", projectID).Find(&jobs).Error; err != nil {
		t.Fatalf("load jobs: %v", err)
	}
	if len(jobs) != 1 {
		t.Fatalf("deep job count = %d, want 1", len(jobs))
	}
	got := jobs[0]
	if got.JobType != models.JobTypeCodeAnalysisDeepEnrich {
		t.Fatalf("job type = %s, want %s", got.JobType, models.JobTypeCodeAnalysisDeepEnrich)
	}
	if got.Priority != models.PriorityDeepEnrichment {
		t.Fatalf("priority = %d, want %d", got.Priority, models.PriorityDeepEnrichment)
	}
	if got.QueueLane != models.JobQueueLaneBatch {
		t.Fatalf("queue lane = %s, want %s", got.QueueLane, models.JobQueueLaneBatch)
	}
	if got.MaxAttempts != 1 {
		t.Fatalf("max attempts = %d, want 1", got.MaxAttempts)
	}
}

func TestTriggerDeepEnrichmentSkipsUnsupportedLanguage(t *testing.T) {
	db := newDeepEnrichmentTestDB(t)
	w := &Worker{
		db:          db,
		engineFlags: analyzerpkg.EngineFlags{JoernEngine: true},
		logger:      slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelError})),
	}

	w.triggerDeepEnrichment(&models.Job{
		ID:        uuid.New(),
		ProjectID: uuid.New(),
		Status:    models.JobStatusSuccess,
		JobType:   models.JobTypeCodeAnalysis,
		Language:  analyzerpkg.LanguageGo,
	})

	var count int64
	if err := db.Model(&models.Job{}).Count(&count).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if count != 0 {
		t.Fatalf("deep job count = %d, want 0", count)
	}
}

func newDeepEnrichmentTestDB(t *testing.T) *gorm.DB {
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
	if err := db.Exec(`
		CREATE TABLE jobs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL DEFAULT 5,
			queue_lane text NOT NULL DEFAULT 'interactive',
			available_at datetime,
			max_attempts integer NOT NULL DEFAULT 0,
			error_class text NOT NULL DEFAULT 'unknown',
			worker_id text,
			language text NOT NULL,
			commit_hash text,
			analyzer_version text,
			progress integer DEFAULT 0,
			options text,
			error_message text,
			attempts integer DEFAULT 0,
			locked_at datetime,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)
	`).Error; err != nil {
		t.Fatalf("create jobs: %v", err)
	}
	return db.WithContext(context.Background())
}
