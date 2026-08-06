package queue

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/gorm"
)

func TestDequeueClaimsAvailablePendingJob(t *testing.T) {
	db := newQueueTestDB(t)
	now := time.Now().UTC()
	job := seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.Attempts = 1
		job.CreatedAt = now.Add(-time.Minute)
	})

	before := time.Now().UTC()
	got, err := New(db).Dequeue(context.Background(), "go")
	after := time.Now().UTC()
	if err != nil {
		t.Fatalf("dequeue: %v", err)
	}
	if got == nil {
		t.Fatal("dequeue returned nil job, want claimed job")
	}
	if got.ID != job.ID {
		t.Fatalf("job id = %s, want %s", got.ID, job.ID)
	}
	if got.Status != models.JobStatusProcessing {
		t.Fatalf("status = %s, want processing", got.Status)
	}
	if got.Attempts != 2 {
		t.Fatalf("attempts = %d, want 2", got.Attempts)
	}
	if got.LockedAt == nil {
		t.Fatal("locked_at is nil, want claim timestamp")
	}
	if got.LockedAt.Before(before) || got.LockedAt.After(after.Add(time.Second)) {
		t.Fatalf("locked_at = %v, want between %v and %v", got.LockedAt, before, after)
	}
	if got.StartedAt == nil {
		t.Fatal("started_at is nil, want claim timestamp")
	}
}

func TestDequeueOrdersByPriorityThenFIFO(t *testing.T) {
	db := newQueueTestDB(t)
	base := time.Now().UTC().Add(-time.Hour)
	laterHighPriority := seedQueueJob(t, db, func(job *models.Job) {
		job.Priority = 1
		job.CreatedAt = base.Add(3 * time.Minute)
	})
	olderDefaultPriority := seedQueueJob(t, db, func(job *models.Job) {
		job.Priority = 5
		job.CreatedAt = base
	})
	newerDefaultPriority := seedQueueJob(t, db, func(job *models.Job) {
		job.Priority = 5
		job.CreatedAt = base.Add(time.Minute)
	})

	q := New(db)
	first, err := q.Dequeue(context.Background(), "go")
	if err != nil {
		t.Fatalf("first dequeue: %v", err)
	}
	if first == nil || first.ID != laterHighPriority.ID {
		t.Fatalf("first job id = %v, want high-priority job %s", jobID(first), laterHighPriority.ID)
	}

	second, err := q.Dequeue(context.Background(), "go")
	if err != nil {
		t.Fatalf("second dequeue: %v", err)
	}
	if second == nil || second.ID != olderDefaultPriority.ID {
		t.Fatalf("second job id = %v, want older same-priority job %s", jobID(second), olderDefaultPriority.ID)
	}

	third, err := q.Dequeue(context.Background(), "go")
	if err != nil {
		t.Fatalf("third dequeue: %v", err)
	}
	if third == nil || third.ID != newerDefaultPriority.ID {
		t.Fatalf("third job id = %v, want newer same-priority job %s", jobID(third), newerDefaultPriority.ID)
	}
}

func TestDequeueFiltersByLanguage(t *testing.T) {
	db := newQueueTestDB(t)
	goJob := seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.Priority = 1
	})
	javaJob := seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "java"
		job.Priority = 9
	})

	got, err := New(db).Dequeue(context.Background(), "java")
	if err != nil {
		t.Fatalf("dequeue: %v", err)
	}
	if got == nil || got.ID != javaJob.ID {
		t.Fatalf("job id = %v, want java job %s", jobID(got), javaJob.ID)
	}

	gotGo := loadQueueJob(t, db, goJob.ID)
	if gotGo.Status != models.JobStatusPending {
		t.Fatalf("go job status = %s, want pending", gotGo.Status)
	}
}

func TestDequeueSkipsUnavailableAndExhaustedJobs(t *testing.T) {
	tests := []struct {
		name     string
		mutate   func(*models.Job)
		wantNil  bool
		addReady bool
	}{
		{
			name: "future available_at",
			mutate: func(job *models.Job) {
				future := time.Now().UTC().Add(time.Hour)
				job.AvailableAt = &future
				job.Priority = 1
			},
			wantNil: true,
		},
		{
			name: "future available_at skipped when ready job exists",
			mutate: func(job *models.Job) {
				future := time.Now().UTC().Add(time.Hour)
				job.AvailableAt = &future
				job.Priority = 1
			},
			addReady: true,
		},
		{
			name: "attempts at max",
			mutate: func(job *models.Job) {
				job.Attempts = MaxAttempts
				job.Priority = 1
			},
			wantNil: true,
		},
		{
			name: "attempts at max skipped when retryable job exists",
			mutate: func(job *models.Job) {
				job.Attempts = MaxAttempts
				job.Priority = 1
			},
			addReady: true,
		},
		{
			name:    "no pending jobs",
			mutate:  nil,
			wantNil: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			db := newQueueTestDB(t)
			var ready models.Job
			if tt.mutate != nil {
				seedQueueJob(t, db, tt.mutate)
			}
			if tt.addReady {
				ready = seedQueueJob(t, db, func(job *models.Job) {
					job.Priority = 9
				})
			}

			got, err := New(db).Dequeue(context.Background(), "go")
			if err != nil {
				t.Fatalf("dequeue: %v", err)
			}
			if tt.wantNil {
				if got != nil {
					t.Fatalf("job id = %s, want nil", got.ID)
				}
				return
			}
			if got == nil || got.ID != ready.ID {
				t.Fatalf("job id = %v, want ready fallback job %s", jobID(got), ready.ID)
			}
		})
	}
}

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
	tests := []struct {
		name         string
		attempts     int
		wantBase     time.Duration
		wantRetryMax bool
	}{
		{name: "first attempt", attempts: 1, wantBase: 30 * time.Second},
		{name: "second attempt", attempts: 2, wantBase: time.Minute},
		{name: "capped attempt", attempts: 7, wantBase: retryMaxDelay, wantRetryMax: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			db := newQueueTestDB(t)
			locked := time.Now().UTC().Add(-time.Minute)
			jobID := uuid.MustParse("11111111-1111-1111-1111-111111111111")
			job := seedQueueJob(t, db, func(job *models.Job) {
				job.ID = jobID
				job.Status = models.JobStatusProcessing
				job.Language = "java"
				job.Attempts = tt.attempts
				job.LockedAt = &locked
			})

			before := time.Now().UTC()
			if err := New(db).UpdateStatus(context.Background(), job.ID.String(), models.JobStatusPending, "compile failed"); err != nil {
				t.Fatalf("update status: %v", err)
			}
			after := time.Now().UTC()

			got := loadQueueJob(t, db, job.ID)
			if got.Status != models.JobStatusPending {
				t.Fatalf("status = %s, want pending", got.Status)
			}
			if got.LockedAt != nil {
				t.Fatalf("locked_at = %v, want nil", got.LockedAt)
			}
			if got.ErrorClass != models.JobErrorClassRetryable {
				t.Fatalf("error_class = %s, want retryable", got.ErrorClass)
			}
			if got.ErrorMessage != "compile failed" {
				t.Fatalf("error_message = %q, want compile failed", got.ErrorMessage)
			}
			if got.AvailableAt == nil {
				t.Fatal("available_at is nil, want retry timestamp")
			}
			jitter := retryJitterForTest(job.ID.String())
			wantMin := before.Add(tt.wantBase + jitter)
			wantMax := after.Add(tt.wantBase + jitter + 50*time.Millisecond)
			if got.AvailableAt.Before(wantMin) || got.AvailableAt.After(wantMax) {
				t.Fatalf("available_at = %v, want between %v and %v", got.AvailableAt, wantMin, wantMax)
			}
			if tt.wantRetryMax && got.AvailableAt.Sub(before) > retryMaxDelay+jitter+time.Second {
				t.Fatalf("available_at delay = %v, want capped near %v", got.AvailableAt.Sub(before), retryMaxDelay+jitter)
			}
		})
	}
}

func TestUpdateStatusTerminalStates(t *testing.T) {
	tests := []struct {
		name      string
		status    models.JobStatus
		errorMsg  string
		wantError string
	}{
		{name: "success", status: models.JobStatusSuccess},
		{name: "failed", status: models.JobStatusFailed, errorMsg: "analysis crashed", wantError: "analysis crashed"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			db := newQueueTestDB(t)
			locked := time.Now().UTC().Add(-time.Minute)
			available := time.Now().UTC().Add(time.Minute)
			job := seedQueueJob(t, db, func(job *models.Job) {
				job.Status = models.JobStatusProcessing
				job.LockedAt = &locked
				job.AvailableAt = &available
			})

			before := time.Now().UTC()
			if err := New(db).UpdateStatus(context.Background(), job.ID.String(), tt.status, tt.errorMsg); err != nil {
				t.Fatalf("update status: %v", err)
			}
			after := time.Now().UTC()

			got := loadQueueJob(t, db, job.ID)
			if got.Status != tt.status {
				t.Fatalf("status = %s, want %s", got.Status, tt.status)
			}
			if got.LockedAt != nil {
				t.Fatalf("locked_at = %v, want nil", got.LockedAt)
			}
			if got.AvailableAt != nil {
				t.Fatalf("available_at = %v, want nil", got.AvailableAt)
			}
			if got.CompletedAt == nil {
				t.Fatal("completed_at is nil, want terminal timestamp")
			}
			if got.CompletedAt.Before(before) || got.CompletedAt.After(after.Add(time.Second)) {
				t.Fatalf("completed_at = %v, want between %v and %v", got.CompletedAt, before, after)
			}
			if got.ErrorMessage != tt.wantError {
				t.Fatalf("error_message = %q, want %q", got.ErrorMessage, tt.wantError)
			}
		})
	}
}

func TestMarkSuccessAndMarkFailed(t *testing.T) {
	t.Run("mark success", func(t *testing.T) {
		db := newQueueTestDB(t)
		job := seedQueueJob(t, db, func(job *models.Job) {
			job.Status = models.JobStatusProcessing
		})

		if err := New(db).MarkSuccess(context.Background(), job.ID.String()); err != nil {
			t.Fatalf("mark success: %v", err)
		}

		got := loadQueueJob(t, db, job.ID)
		if got.Status != models.JobStatusSuccess {
			t.Fatalf("status = %s, want success", got.Status)
		}
		if got.CompletedAt == nil {
			t.Fatal("completed_at is nil, want success timestamp")
		}
		if got.ErrorMessage != "" {
			t.Fatalf("error_message = %q, want empty", got.ErrorMessage)
		}
	})

	t.Run("mark failed", func(t *testing.T) {
		db := newQueueTestDB(t)
		job := seedQueueJob(t, db, func(job *models.Job) {
			job.Status = models.JobStatusProcessing
		})

		if err := New(db).MarkFailed(context.Background(), job.ID.String(), "worker exited"); err != nil {
			t.Fatalf("mark failed: %v", err)
		}

		got := loadQueueJob(t, db, job.ID)
		if got.Status != models.JobStatusFailed {
			t.Fatalf("status = %s, want failed", got.Status)
		}
		if got.CompletedAt == nil {
			t.Fatal("completed_at is nil, want failed timestamp")
		}
		if got.ErrorMessage != "worker exited" {
			t.Fatalf("error_message = %q, want worker exited", got.ErrorMessage)
		}
	})
}

func TestHeartbeatRefreshesLockedAt(t *testing.T) {
	db := newQueueTestDB(t)
	oldLockedAt := time.Now().UTC().Add(-5 * time.Minute)
	job := seedQueueJob(t, db, func(job *models.Job) {
		job.Status = models.JobStatusProcessing
		job.LockedAt = &oldLockedAt
	})

	before := time.Now()
	if err := New(db).Heartbeat(context.Background(), job.ID.String()); err != nil {
		t.Fatalf("heartbeat: %v", err)
	}
	after := time.Now()

	got := loadQueueJob(t, db, job.ID)
	if got.LockedAt == nil {
		t.Fatal("locked_at is nil, want refreshed timestamp")
	}
	if !got.LockedAt.After(oldLockedAt) {
		t.Fatalf("locked_at = %v, want after old value %v", got.LockedAt, oldLockedAt)
	}
	if got.LockedAt.Before(before) || got.LockedAt.After(after.Add(time.Second)) {
		t.Fatalf("locked_at = %v, want between %v and %v", got.LockedAt, before, after)
	}
}

func TestUpdateProgressWritesBoundaries(t *testing.T) {
	db := newQueueTestDB(t)
	job := seedQueueJob(t, db, nil)
	q := New(db)

	if err := q.UpdateProgress(context.Background(), job.ID.String(), 0); err != nil {
		t.Fatalf("update progress 0: %v", err)
	}
	if got := loadQueueJob(t, db, job.ID); got.Progress != 0 {
		t.Fatalf("progress = %d, want 0", got.Progress)
	}

	if err := q.UpdateProgress(context.Background(), job.ID.String(), 100); err != nil {
		t.Fatalf("update progress 100: %v", err)
	}
	if got := loadQueueJob(t, db, job.ID); got.Progress != 100 {
		t.Fatalf("progress = %d, want 100", got.Progress)
	}
}

func TestPendingCountFiltersLanguageAvailabilityAndAttempts(t *testing.T) {
	db := newQueueTestDB(t)
	now := time.Now().UTC()
	past := now.Add(-time.Minute)
	future := now.Add(time.Minute)
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.AvailableAt = nil
	})
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.AvailableAt = &past
	})
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.AvailableAt = &future
	})
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.Attempts = MaxAttempts
	})
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "go"
		job.Status = models.JobStatusProcessing
	})
	seedQueueJob(t, db, func(job *models.Job) {
		job.Language = "java"
		job.AvailableAt = nil
	})

	goCount, err := New(db).PendingCount(context.Background(), "go")
	if err != nil {
		t.Fatalf("pending count go: %v", err)
	}
	if goCount != 2 {
		t.Fatalf("go pending count = %d, want 2", goCount)
	}

	javaCount, err := New(db).PendingCount(context.Background(), "java")
	if err != nil {
		t.Fatalf("pending count java: %v", err)
	}
	if javaCount != 1 {
		t.Fatalf("java pending count = %d, want 1", javaCount)
	}
}

func TestGetJobHitAndMiss(t *testing.T) {
	db := newQueueTestDB(t)
	job := seedQueueJob(t, db, nil)

	got, err := New(db).GetJob(context.Background(), job.ID.String())
	if err != nil {
		t.Fatalf("get job hit: %v", err)
	}
	if got.ID != job.ID {
		t.Fatalf("job id = %s, want %s", got.ID, job.ID)
	}

	missingID := uuid.New().String()
	got, err = New(db).GetJob(context.Background(), missingID)
	if !errors.Is(err, ErrJobNotFound) {
		t.Fatalf("get job missing err = %v, want ErrJobNotFound", err)
	}
	if got != nil {
		t.Fatalf("missing job = %+v, want nil", got)
	}
}

func TestJobAttempts(t *testing.T) {
	db := newQueueTestDB(t)
	job := seedQueueJob(t, db, func(job *models.Job) {
		job.Attempts = 2
	})

	attempts, err := New(db).jobAttempts(context.Background(), job.ID.String())
	if err != nil {
		t.Fatalf("job attempts: %v", err)
	}
	if attempts != 2 {
		t.Fatalf("attempts = %d, want 2", attempts)
	}
}

func TestRecoverStaleJobsRequeuesAndFailsByAttempts(t *testing.T) {
	db := newQueueTestDB(t)
	stale := time.Now().UTC().Add(-LockTimeout - time.Minute)
	fresh := time.Now().UTC().Add(-LockTimeout + time.Minute)
	retryable := seedQueueJob(t, db, func(job *models.Job) {
		job.Status = models.JobStatusProcessing
		job.Attempts = MaxAttempts - 1
		job.LockedAt = &stale
	})
	exhausted := seedQueueJob(t, db, func(job *models.Job) {
		job.Status = models.JobStatusProcessing
		job.Attempts = MaxAttempts
		job.LockedAt = &stale
	})
	notStale := seedQueueJob(t, db, func(job *models.Job) {
		job.Status = models.JobStatusProcessing
		job.Attempts = MaxAttempts - 1
		job.LockedAt = &fresh
	})

	before := time.Now().UTC()
	requeued, failed, err := New(db).RecoverStaleJobs(context.Background(), RecoverStaleJobsOptions{})
	after := time.Now().UTC()
	if err != nil {
		t.Fatalf("recover stale jobs: %v", err)
	}
	if requeued != 1 || failed != 1 {
		t.Fatalf("recover = (%d,%d), want (1,1)", requeued, failed)
	}

	gotRetryable := loadQueueJob(t, db, retryable.ID)
	if gotRetryable.Status != models.JobStatusPending {
		t.Fatalf("retryable status = %s, want pending", gotRetryable.Status)
	}
	if gotRetryable.LockedAt != nil {
		t.Fatalf("retryable locked_at = %v, want nil", gotRetryable.LockedAt)
	}
	if gotRetryable.ErrorClass != models.JobErrorClassRetryable {
		t.Fatalf("retryable error_class = %s, want retryable", gotRetryable.ErrorClass)
	}
	if gotRetryable.AvailableAt == nil || gotRetryable.AvailableAt.Before(before.Add(retryBaseDelay)) || gotRetryable.AvailableAt.After(after.Add(retryBaseDelay+time.Second)) {
		t.Fatalf("retryable available_at = %v, want retry backoff after recover", gotRetryable.AvailableAt)
	}

	gotExhausted := loadQueueJob(t, db, exhausted.ID)
	if gotExhausted.Status != models.JobStatusFailed {
		t.Fatalf("exhausted status = %s, want failed", gotExhausted.Status)
	}
	if gotExhausted.LockedAt != nil {
		t.Fatalf("exhausted locked_at = %v, want nil", gotExhausted.LockedAt)
	}
	if gotExhausted.AvailableAt != nil {
		t.Fatalf("exhausted available_at = %v, want nil", gotExhausted.AvailableAt)
	}
	if gotExhausted.CompletedAt == nil || gotExhausted.CompletedAt.Before(before) || gotExhausted.CompletedAt.After(after.Add(time.Second)) {
		t.Fatalf("exhausted completed_at = %v, want terminal timestamp", gotExhausted.CompletedAt)
	}
	if gotExhausted.ErrorMessage != "lock timeout reached after max attempts; worker likely crashed mid-job" {
		t.Fatalf("exhausted error_message = %q", gotExhausted.ErrorMessage)
	}

	gotFresh := loadQueueJob(t, db, notStale.ID)
	if gotFresh.Status != models.JobStatusProcessing {
		t.Fatalf("fresh status = %s, want processing", gotFresh.Status)
	}
	if gotFresh.LockedAt == nil || !gotFresh.LockedAt.Equal(fresh) {
		t.Fatalf("fresh locked_at = %v, want unchanged %v", gotFresh.LockedAt, fresh)
	}
}

func newQueueTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	enableSQLiteQueueLockCompatibility(db)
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

func seedQueueJob(t *testing.T, db *gorm.DB, mutate func(*models.Job)) models.Job {
	t.Helper()
	now := time.Now().UTC()
	job := models.Job{
		ID:         uuid.New(),
		ProjectID:  uuid.New(),
		Status:     models.JobStatusPending,
		JobType:    models.JobTypeCodeAnalysis,
		Priority:   models.PriorityDefault,
		QueueLane:  models.JobQueueLaneInteractive,
		ErrorClass: models.JobErrorClassUnknown,
		Language:   "go",
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	if mutate != nil {
		mutate(&job)
	}
	if err := db.Create(&job).Error; err != nil {
		t.Fatalf("seed job: %v", err)
	}
	return job
}

func loadQueueJob(t *testing.T, db *gorm.DB, id uuid.UUID) models.Job {
	t.Helper()
	var got models.Job
	if err := db.First(&got, "id = ?", id).Error; err != nil {
		t.Fatalf("load job %s: %v", id, err)
	}
	return got
}

func jobID(job *models.Job) uuid.UUID {
	if job == nil {
		return uuid.Nil
	}
	return job.ID
}

func retryJitterForTest(jobID string) time.Duration {
	var sum int
	for i := 0; i < len(jobID); i++ {
		sum += int(jobID[i])
	}
	return time.Duration(sum%1000) * time.Millisecond
}

// SQLite cannot parse PostgreSQL's FOR UPDATE SKIP LOCKED clause. The wrapper
// strips only that lock clause so sqlite unit tests can exercise Dequeue's
// filtering, ordering, and state transition logic without changing production
// queue code.
func enableSQLiteQueueLockCompatibility(db *gorm.DB) {
	wrapped := sqliteLockCompatPool{pool: db.ConnPool}
	db.ConnPool = wrapped
	db.Statement.ConnPool = wrapped
}

type sqliteLockCompatPool struct {
	pool gorm.ConnPool
}

func (p sqliteLockCompatPool) PrepareContext(ctx context.Context, query string) (*sql.Stmt, error) {
	return p.pool.PrepareContext(ctx, stripPostgresLockClause(query))
}

func (p sqliteLockCompatPool) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
	return p.pool.ExecContext(ctx, stripPostgresLockClause(query), args...)
}

func (p sqliteLockCompatPool) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
	return p.pool.QueryContext(ctx, stripPostgresLockClause(query), args...)
}

func (p sqliteLockCompatPool) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
	return p.pool.QueryRowContext(ctx, stripPostgresLockClause(query), args...)
}

func (p sqliteLockCompatPool) BeginTx(ctx context.Context, opts *sql.TxOptions) (gorm.ConnPool, error) {
	switch beginner := p.pool.(type) {
	case gorm.TxBeginner:
		tx, err := beginner.BeginTx(ctx, opts)
		if err != nil {
			return nil, err
		}
		return &sqliteLockCompatTx{tx: tx}, nil
	case gorm.ConnPoolBeginner:
		tx, err := beginner.BeginTx(ctx, opts)
		if err != nil {
			return nil, err
		}
		return sqliteLockCompatPool{pool: tx}, nil
	default:
		return nil, gorm.ErrInvalidTransaction
	}
}

type sqliteLockCompatTx struct {
	tx *sql.Tx
}

func (tx sqliteLockCompatTx) PrepareContext(ctx context.Context, query string) (*sql.Stmt, error) {
	return tx.tx.PrepareContext(ctx, stripPostgresLockClause(query))
}

func (tx sqliteLockCompatTx) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
	return tx.tx.ExecContext(ctx, stripPostgresLockClause(query), args...)
}

func (tx sqliteLockCompatTx) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
	return tx.tx.QueryContext(ctx, stripPostgresLockClause(query), args...)
}

func (tx sqliteLockCompatTx) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
	return tx.tx.QueryRowContext(ctx, stripPostgresLockClause(query), args...)
}

func (tx sqliteLockCompatTx) Commit() error {
	return tx.tx.Commit()
}

func (tx sqliteLockCompatTx) Rollback() error {
	return tx.tx.Rollback()
}

func stripPostgresLockClause(query string) string {
	return strings.Replace(query, "FOR UPDATE SKIP LOCKED", "", 1)
}
