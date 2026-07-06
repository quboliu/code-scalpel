//go:build integration

package queue

import (
	"context"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestConcurrentDequeueDoesNotDispatchSameJobTwice(t *testing.T) {
	if os.Getenv("CS_TEST_STACK") != "1" {
		t.Fatal("CS_TEST_STACK=1 required (fail-closed: refuse to run against non-test DB)")
	}
	dsn := os.Getenv("CS_QUEUE_TEST_DSN")
	if dsn == "" {
		t.Fatal("CS_QUEUE_TEST_DSN required")
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect queue test DB: %v", err)
	}
	prepareQueueIntegrationDB(t, db)

	const (
		jobCount    = 20
		workerCount = 8
		language    = "go"
	)
	base := time.Now().UTC().Add(-time.Minute)
	jobs := make([]models.Job, 0, jobCount)
	for i := 0; i < jobCount; i++ {
		createdAt := base.Add(time.Duration(i) * time.Millisecond)
		jobs = append(jobs, models.Job{
			ID:         uuid.New(),
			ProjectID:  uuid.New(),
			Status:     models.JobStatusPending,
			JobType:    models.JobTypeCodeAnalysis,
			Priority:   models.PriorityDefault,
			QueueLane:  models.JobQueueLaneInteractive,
			ErrorClass: models.JobErrorClassUnknown,
			Language:   language,
			CreatedAt:  createdAt,
			UpdatedAt:  createdAt,
		})
	}
	if err := db.Create(&jobs).Error; err != nil {
		t.Fatalf("seed jobs: %v", err)
	}

	q := New(db)
	var wg sync.WaitGroup
	var mu sync.Mutex
	claimedIDs := make([]uuid.UUID, 0, jobCount)
	errs := make(chan error, workerCount)
	for i := 0; i < workerCount; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				job, err := q.Dequeue(context.Background(), language)
				if err != nil {
					errs <- err
					return
				}
				if job == nil {
					return
				}
				mu.Lock()
				claimedIDs = append(claimedIDs, job.ID)
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("dequeue worker error: %v", err)
		}
	}

	if len(claimedIDs) != jobCount {
		t.Fatalf("claimed jobs = %d, want %d", len(claimedIDs), jobCount)
	}
	seen := make(map[uuid.UUID]struct{}, jobCount)
	for _, id := range claimedIDs {
		if _, exists := seen[id]; exists {
			t.Fatalf("job %s claimed more than once", id)
		}
		seen[id] = struct{}{}
	}

	var processing int64
	if err := db.Model(&models.Job{}).
		Where("language = ? AND status = ?", language, models.JobStatusProcessing).
		Count(&processing).Error; err != nil {
		t.Fatalf("count processing jobs: %v", err)
	}
	if processing != jobCount {
		t.Fatalf("processing jobs = %d, want %d", processing, jobCount)
	}

	var pending int64
	if err := db.Model(&models.Job{}).
		Where("language = ? AND status = ?", language, models.JobStatusPending).
		Count(&pending).Error; err != nil {
		t.Fatalf("count pending jobs: %v", err)
	}
	if pending != 0 {
		t.Fatalf("pending jobs = %d, want 0", pending)
	}
}

func prepareQueueIntegrationDB(t *testing.T, db *gorm.DB) {
	t.Helper()
	if err := db.Exec(`DROP TABLE IF EXISTS jobs`).Error; err != nil {
		t.Fatalf("drop jobs table: %v", err)
	}
	if err := db.Exec(`
		CREATE TABLE jobs (
			id uuid PRIMARY KEY,
			project_id uuid NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL DEFAULT 5,
			queue_lane text NOT NULL DEFAULT 'interactive',
			available_at timestamptz,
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
			locked_at timestamptz,
			started_at timestamptz,
			completed_at timestamptz,
			created_at timestamptz,
			updated_at timestamptz
		)
	`).Error; err != nil {
		t.Fatalf("create jobs table: %v", err)
	}
}
