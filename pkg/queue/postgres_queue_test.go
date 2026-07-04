package queue

import (
	"context"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/gorm"
)

func TestRecoverStaleJobsHonorsOwnershipFilter(t *testing.T) {
	db := newQueueTestDB(t)
	stale := time.Now().UTC().Add(-LockTimeout - time.Minute)
	projectID := uuid.New()
	codeJob := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusProcessing, JobType: models.JobTypeCodeAnalysis, Language: "go", Attempts: 1, LockedAt: &stale}
	artifactJob := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusProcessing, JobType: models.JobTypeArtifactProfile, Language: "generation", Attempts: 1, LockedAt: &stale}
	hookJob := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusProcessing, JobType: models.JobTypeHookExecute, Language: "generation", Attempts: 1, LockedAt: &stale}
	if err := db.Create(&[]models.Job{codeJob, artifactJob, hookJob}).Error; err != nil {
		t.Fatalf("seed jobs: %v", err)
	}

	requeued, failed, err := New(db).RecoverStaleJobs(context.Background(), RecoverStaleJobsOptions{
		Language: "go",
		ExcludeJobTypes: []models.JobType{
			models.JobTypeArtifactEnrich,
			models.JobTypeArtifactLexicon,
			models.JobTypeArtifactProfile,
			models.JobTypeArtifactDiagram,
			models.JobTypeHookExecute,
		},
	})
	if err != nil {
		t.Fatalf("recover stale: %v", err)
	}
	if requeued != 1 || failed != 0 {
		t.Fatalf("recover = (%d,%d), want (1,0)", requeued, failed)
	}

	var gotCode, gotArtifact, gotHook models.Job
	if err := db.First(&gotCode, "id = ?", codeJob.ID).Error; err != nil {
		t.Fatalf("load code job: %v", err)
	}
	if err := db.First(&gotArtifact, "id = ?", artifactJob.ID).Error; err != nil {
		t.Fatalf("load artifact job: %v", err)
	}
	if err := db.First(&gotHook, "id = ?", hookJob.ID).Error; err != nil {
		t.Fatalf("load hook job: %v", err)
	}
	if gotCode.Status != models.JobStatusPending {
		t.Fatalf("code job status = %s, want pending", gotCode.Status)
	}
	if gotCode.AvailableAt == nil || !gotCode.AvailableAt.After(time.Now().UTC()) {
		t.Fatalf("code job available_at = %v, want future timestamp", gotCode.AvailableAt)
	}
	if gotArtifact.Status != models.JobStatusProcessing {
		t.Fatalf("artifact job status = %s, want processing", gotArtifact.Status)
	}
	if gotHook.Status != models.JobStatusProcessing {
		t.Fatalf("hook job status = %s, want processing", gotHook.Status)
	}
}

func TestUpdateStatusPendingSetsRetryBackoff(t *testing.T) {
	db := newQueueTestDB(t)
	projectID := uuid.New()
	job := models.Job{
		ID:        uuid.New(),
		ProjectID: projectID,
		Status:    models.JobStatusProcessing,
		JobType:   models.JobTypeCodeAnalysis,
		Language:  "java",
		Attempts:  2,
	}
	if err := db.Create(&job).Error; err != nil {
		t.Fatalf("seed job: %v", err)
	}

	if err := New(db).UpdateStatus(context.Background(), job.ID.String(), models.JobStatusPending, "compile failed"); err != nil {
		t.Fatalf("update status: %v", err)
	}

	var got models.Job
	if err := db.First(&got, "id = ?", job.ID).Error; err != nil {
		t.Fatalf("load job: %v", err)
	}
	if got.Status != models.JobStatusPending {
		t.Fatalf("status = %s, want pending", got.Status)
	}
	if got.ErrorClass != models.JobErrorClassRetryable {
		t.Fatalf("error_class = %s, want retryable", got.ErrorClass)
	}
	if got.AvailableAt == nil || !got.AvailableAt.After(time.Now().UTC()) {
		t.Fatalf("available_at = %v, want future timestamp", got.AvailableAt)
	}
}

func newQueueTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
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
	return db
}
