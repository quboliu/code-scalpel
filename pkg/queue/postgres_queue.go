// Package queue provides a PostgreSQL-based task queue using the SKIP LOCKED pattern.
package queue

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
)

var (
	ErrNoJobsAvailable = errors.New("no jobs available")
	ErrJobNotFound     = errors.New("job not found")
)

const (
	// MaxAttempts is the maximum number of retry attempts for a job
	MaxAttempts = 3
	// LockTimeout is the duration after which a locked job is considered stale
	LockTimeout    = 10 * time.Minute
	retryBaseDelay = 30 * time.Second
	retryMaxDelay  = 10 * time.Minute
)

// Queue provides a PostgreSQL-based task queue using SKIP LOCKED.
type Queue struct {
	db *gorm.DB
}

type RecoverStaleJobsOptions struct {
	Language        string
	IncludeJobTypes []models.JobType
	ExcludeJobTypes []models.JobType
}

// New creates a new Queue instance.
func New(db *gorm.DB) *Queue {
	return &Queue{db: db}
}

// Dequeue attempts to claim a pending job for the specified language.
// It uses SELECT ... FOR UPDATE SKIP LOCKED to safely claim jobs in concurrent environments.
func (q *Queue) Dequeue(ctx context.Context, language string) (*models.Job, error) {
	ctx, span := tracing.Tracer("github.com/quboliu/code-scalpel/backend/pkg/queue").Start(ctx, "queue.dequeue")
	defer span.End()
	span.SetAttributes(attribute.String("job.language", language))

	var job models.Job

	err := q.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Find a pending job that hasn't exceeded max attempts
		// Use FOR UPDATE SKIP LOCKED to avoid blocking
		query := `
			SELECT * FROM jobs
			WHERE status = 'pending'
			AND language = ?
			AND attempts < COALESCE(NULLIF(max_attempts, 0), ?)
			AND (available_at IS NULL OR available_at <= ?)
			ORDER BY priority ASC, created_at ASC
			LIMIT 1
			FOR UPDATE SKIP LOCKED
		`

		now := time.Now().UTC()
		if err := tx.Raw(query, language, MaxAttempts, now).Scan(&job).Error; err != nil {
			return err
		}

		if job.ID.String() == "00000000-0000-0000-0000-000000000000" {
			return ErrNoJobsAvailable
		}

		// Lock the job
		updates := map[string]interface{}{
			"status":     models.JobStatusProcessing,
			"locked_at":  now,
			"started_at": now,
			"attempts":   gorm.Expr("attempts + 1"),
		}

		if err := tx.Model(&job).Updates(updates).Error; err != nil {
			return err
		}

		// Reload to get updated values
		return tx.First(&job, "id = ?", job.ID).Error
	})

	if err != nil {
		if errors.Is(err, ErrNoJobsAvailable) {
			return nil, nil // No jobs available is not an error condition
		}
		wrappedErr := fmt.Errorf("failed to dequeue job: %w", err)
		span.RecordError(wrappedErr)
		span.SetStatus(codes.Error, wrappedErr.Error())
		return nil, wrappedErr
	}

	span.SetAttributes(
		attribute.String("job.id", job.ID.String()),
		attribute.String("job.type", string(job.JobType)),
		attribute.String("job.language", job.Language),
	)

	return &job, nil
}

// UpdateStatus updates the status of a job.
func (q *Queue) UpdateStatus(ctx context.Context, jobID string, status models.JobStatus, errorMsg string) error {
	updates := map[string]interface{}{
		"status":    status,
		"locked_at": nil,
	}

	if status == models.JobStatusSuccess || status == models.JobStatusFailed {
		now := time.Now().UTC()
		updates["completed_at"] = now
		updates["available_at"] = nil
	}
	if status == models.JobStatusPending && errorMsg != "" {
		attempts, err := q.jobAttempts(ctx, jobID)
		if err != nil {
			return err
		}
		availableAt := nextRetryAvailableAt(jobID, attempts, time.Now().UTC())
		updates["available_at"] = &availableAt
		updates["error_class"] = models.JobErrorClassRetryable
	}

	if errorMsg != "" {
		updates["error_message"] = errorMsg
	}

	result := q.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", jobID).
		Updates(updates)

	if result.Error != nil {
		return fmt.Errorf("failed to update job status: %w", result.Error)
	}

	if result.RowsAffected == 0 {
		return ErrJobNotFound
	}

	return nil
}

func (q *Queue) jobAttempts(ctx context.Context, jobID string) (int, error) {
	var job models.Job
	if err := q.db.WithContext(ctx).Select("attempts").First(&job, "id = ?", jobID).Error; err != nil {
		return 0, fmt.Errorf("failed to load job attempts: %w", err)
	}
	return job.Attempts, nil
}

// UpdateProgress updates the progress percentage of a job.
func (q *Queue) UpdateProgress(ctx context.Context, jobID string, progress int) error {
	result := q.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", jobID).
		Update("progress", progress)

	if result.Error != nil {
		return fmt.Errorf("failed to update job progress: %w", result.Error)
	}

	return nil
}

// Heartbeat updates the locked_at timestamp to prevent timeout.
func (q *Queue) Heartbeat(ctx context.Context, jobID string) error {
	result := q.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", jobID).
		Update("locked_at", time.Now())

	if result.Error != nil {
		return fmt.Errorf("failed to update heartbeat: %w", result.Error)
	}

	return nil
}

// RecoverStaleJobs handles jobs whose lock has expired within the caller's
// ownership boundary:
//   - 仍有重试次数 → 重置为 pending，让 worker 重新 pick
//   - 已达 MaxAttempts → 标记 failed，避免烂在 processing 状态导致后续 dequeue
//     永远跳过（之前的 bug：worker 反复被 docker compose 重启打断 3 次后，
//     prometheus 这种长任务会停在 processing 永不退出，UI 也永远看不到 failed）。
//
// 返回 (requeued, failed, err)：分别是被重置回 pending 的数量和被终结为 failed 的数量。
func (q *Queue) RecoverStaleJobs(ctx context.Context, opts RecoverStaleJobsOptions) (int, int, error) {
	staleTime := time.Now().UTC().Add(-LockTimeout)

	requeue := q.staleJobsQuery(ctx, staleTime, opts).
		Where("attempts < COALESCE(NULLIF(max_attempts, 0), ?)", MaxAttempts).
		Updates(map[string]interface{}{
			"status":       models.JobStatusPending,
			"locked_at":    nil,
			"available_at": time.Now().UTC().Add(retryBaseDelay),
			"error_class":  models.JobErrorClassRetryable,
		})
	if requeue.Error != nil {
		return 0, 0, fmt.Errorf("failed to requeue stale jobs: %w", requeue.Error)
	}

	now := time.Now().UTC()
	fail := q.staleJobsQuery(ctx, staleTime, opts).
		Where("attempts >= COALESCE(NULLIF(max_attempts, 0), ?)", MaxAttempts).
		Updates(map[string]interface{}{
			"status":        models.JobStatusFailed,
			"locked_at":     nil,
			"available_at":  nil,
			"completed_at":  now,
			"error_message": "lock timeout reached after max attempts; worker likely crashed mid-job",
		})
	if fail.Error != nil {
		return int(requeue.RowsAffected), 0, fmt.Errorf("failed to mark exhausted stale jobs failed: %w", fail.Error)
	}

	return int(requeue.RowsAffected), int(fail.RowsAffected), nil
}

func (q *Queue) staleJobsQuery(ctx context.Context, staleTime time.Time, opts RecoverStaleJobsOptions) *gorm.DB {
	query := q.db.WithContext(ctx).Model(&models.Job{}).
		Where("status = ?", models.JobStatusProcessing).
		Where("locked_at < ?", staleTime)
	if opts.Language != "" {
		query = query.Where("language = ?", opts.Language)
	}
	if len(opts.IncludeJobTypes) > 0 {
		query = query.Where("job_type IN ?", opts.IncludeJobTypes)
	}
	if len(opts.ExcludeJobTypes) > 0 {
		query = query.Where("job_type NOT IN ?", opts.ExcludeJobTypes)
	}
	return query
}

// PendingCount returns the number of pending jobs for a language that are
// still eligible for processing.
func (q *Queue) PendingCount(ctx context.Context, language string) (int, error) {
	var count int64
	result := q.db.WithContext(ctx).Model(&models.Job{}).
		Where("status = ?", models.JobStatusPending).
		Where("language = ?", language).
		Where("attempts < COALESCE(NULLIF(max_attempts, 0), ?)", MaxAttempts).
		Where("(available_at IS NULL OR available_at <= ?)", time.Now().UTC()).
		Count(&count)
	if result.Error != nil {
		return 0, fmt.Errorf("failed to count pending jobs: %w", result.Error)
	}
	return int(count), nil
}

// MarkFailed marks a job as failed after all retries are exhausted.
func (q *Queue) MarkFailed(ctx context.Context, jobID string, errorMsg string) error {
	return q.UpdateStatus(ctx, jobID, models.JobStatusFailed, errorMsg)
}

// MarkSuccess marks a job as successfully completed.
func (q *Queue) MarkSuccess(ctx context.Context, jobID string) error {
	return q.UpdateStatus(ctx, jobID, models.JobStatusSuccess, "")
}

func nextRetryAvailableAt(jobID string, attempts int, now time.Time) time.Time {
	if attempts < 1 {
		attempts = 1
	}
	delay := retryBaseDelay
	for i := 1; i < attempts; i++ {
		delay *= 2
		if delay >= retryMaxDelay {
			delay = retryMaxDelay
			break
		}
	}
	if delay > retryMaxDelay {
		delay = retryMaxDelay
	}
	var sum int
	for i := 0; i < len(jobID); i++ {
		sum += int(jobID[i])
	}
	return now.Add(delay + time.Duration(sum%1000)*time.Millisecond)
}

// JobReadyChannel returns the LISTEN channel name for a given language.
func JobReadyChannel(language string) string {
	return "job_ready_" + language
}

// JobCompletedChannel is the channel notified when a job finishes successfully.
const JobCompletedChannel = "job_completed"

// NotifyJobReady sends a pg_notify to wake up workers waiting for jobs.
func (q *Queue) NotifyJobReady(ctx context.Context, language string) {
	sqlDB, err := q.db.DB()
	if err != nil {
		slog.Warn("NotifyJobReady: 获取 sql.DB 失败", "error", err)
		return
	}
	pgNotify(ctx, sqlDB, JobReadyChannel(language), language)
}

// NotifyJobCompleted sends a pg_notify so API servers can invalidate caches.
func (q *Queue) NotifyJobCompleted(ctx context.Context, projectID string) {
	sqlDB, err := q.db.DB()
	if err != nil {
		slog.Warn("NotifyJobCompleted: 获取 sql.DB 失败", "error", err)
		return
	}
	pgNotify(ctx, sqlDB, JobCompletedChannel, projectID)
}

func pgNotify(ctx context.Context, db *sql.DB, channel, payload string) {
	if _, err := db.ExecContext(ctx, "SELECT pg_notify($1, $2)", channel, payload); err != nil {
		slog.Warn("pg_notify 失败", "channel", channel, "error", err)
	}
}

// GetJob retrieves a job by ID.
func (q *Queue) GetJob(ctx context.Context, jobID string) (*models.Job, error) {
	var job models.Job
	if err := q.db.WithContext(ctx).First(&job, "id = ?", jobID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrJobNotFound
		}
		return nil, err
	}
	return &job, nil
}
