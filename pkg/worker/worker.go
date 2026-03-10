// Package worker provides the core worker loop for processing analysis jobs.
package worker

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const (
	// PollInterval is the time between job polling attempts when no jobs are available
	PollInterval = 5 * time.Second
	// HeartbeatInterval is the time between heartbeat updates
	HeartbeatInterval = 30 * time.Second
	// RecoveryInterval is the time between stale job recovery runs
	RecoveryInterval = 1 * time.Minute
)

// Analyzer defines the interface for language-specific code analysis.
type Analyzer interface {
	// Analyze performs code analysis on the given directory and returns an IR result.
	Analyze(ctx context.Context, targetDir string) (*irv1.AnalysisResult, error)
}

// Worker processes analysis jobs from the task queue.
type Worker struct {
	queue    *queue.Queue
	s3       *s3.Client
	neo4j    *neo4jclient.Client
	analyzer Analyzer
	sandbox  sandbox.Sandbox
	language string
	logger   *slog.Logger
}

// Config holds the worker configuration.
type Config struct {
	Queue         *queue.Queue
	S3            *s3.Client
	Neo4j         *neo4jclient.Client
	Analyzer      Analyzer
	SandboxConfig config.SandboxConfig
	Language      string
	Logger        *slog.Logger
}

// New creates a new Worker instance.
func New(cfg Config) *Worker {
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}

	// Create sandbox
	sb := sandbox.MustNew(cfg.SandboxConfig)
	logger.Info("sandbox initialized", "mode", sb.Mode())

	return &Worker{
		queue:    cfg.Queue,
		s3:       cfg.S3,
		neo4j:    cfg.Neo4j,
		analyzer: cfg.Analyzer,
		sandbox:  sb,
		language: cfg.Language,
		logger:   logger,
	}
}

// Run starts the worker loop. It blocks until the context is cancelled.
func (w *Worker) Run(ctx context.Context) error {
	w.logger.Info("worker starting", "language", w.language)

	// Create a cancellable context for graceful shutdown
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	// Handle OS signals for graceful shutdown
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	go func() {
		sig := <-sigCh
		w.logger.Info("received shutdown signal", "signal", sig)
		cancel()
	}()

	// Start recovery goroutine
	go w.runRecoveryLoop(ctx)

	// Main job processing loop
	for {
		select {
		case <-ctx.Done():
			w.logger.Info("worker shutting down")
			return nil
		default:
			if err := w.processNextJob(ctx); err != nil {
				w.logger.Error("error processing job", "error", err)
			}
			// Brief pause before next poll
			select {
			case <-ctx.Done():
				return nil
			case <-time.After(PollInterval):
			}
		}
	}
}

// runRecoveryLoop periodically recovers stale jobs.
func (w *Worker) runRecoveryLoop(ctx context.Context) {
	ticker := time.NewTicker(RecoveryInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			recovered, err := w.queue.RecoverStaleJobs(ctx)
			if err != nil {
				w.logger.Error("failed to recover stale jobs", "error", err)
			} else if recovered > 0 {
				w.logger.Info("recovered stale jobs", "count", recovered)
			}
		}
	}
}

// processNextJob attempts to claim and process a single job.
func (w *Worker) processNextJob(ctx context.Context) error {
	// Try to get a job
	job, err := w.queue.Dequeue(ctx, w.language)
	if err != nil {
		return fmt.Errorf("failed to dequeue job: %w", err)
	}

	if job == nil {
		// No jobs available
		return nil
	}

	// Track job metrics
	start := time.Now()
	metrics.JobsInProgress.Inc()
	defer metrics.JobsInProgress.Dec()

	w.logger.Info("processing job",
		"job_id", job.ID,
		"project_id", job.ProjectID,
		"attempt", job.Attempts)

	// Start heartbeat goroutine
	heartbeatCtx, cancelHeartbeat := context.WithCancel(ctx)
	defer cancelHeartbeat()
	go w.runHeartbeat(heartbeatCtx, job.ID.String())

	// Process the job
	if err := w.executeJob(ctx, job); err != nil {
		w.logger.Error("job failed",
			"job_id", job.ID,
			"error", err,
			"attempt", job.Attempts)

		// Record failure metrics
		metrics.JobsProcessedTotal.WithLabelValues("failed", w.language).Inc()
		metrics.JobDuration.WithLabelValues(w.language).Observe(time.Since(start).Seconds())

		// Check if we've exhausted retries
		if job.Attempts >= queue.MaxAttempts {
			w.queue.MarkFailed(ctx, job.ID.String(), fmt.Sprintf("max retries exceeded: %v", err))
		} else {
			// Mark as pending for retry
			metrics.JobRetries.WithLabelValues(w.language).Inc()
			w.queue.UpdateStatus(ctx, job.ID.String(), models.JobStatusPending, err.Error())
		}
		return nil
	}

	// Mark as successful
	if err := w.queue.MarkSuccess(ctx, job.ID.String()); err != nil {
		return fmt.Errorf("failed to mark job as success: %w", err)
	}

	// Record success metrics
	metrics.JobsProcessedTotal.WithLabelValues("success", w.language).Inc()
	metrics.JobDuration.WithLabelValues(w.language).Observe(time.Since(start).Seconds())

	w.logger.Info("job completed successfully", "job_id", job.ID)
	return nil
}

// runHeartbeat sends periodic heartbeats to prevent job timeout.
func (w *Worker) runHeartbeat(ctx context.Context, jobID string) {
	ticker := time.NewTicker(HeartbeatInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := w.queue.Heartbeat(ctx, jobID); err != nil {
				w.logger.Warn("heartbeat failed", "job_id", jobID, "error", err)
			}
		}
	}
}

// executeJob performs the actual job processing.
func (w *Worker) executeJob(ctx context.Context, job *models.Job) error {
	// Update progress: Starting
	w.queue.UpdateProgress(ctx, job.ID.String(), 10)

	// Step 1: Download source code from S3
	tempDir, cleanup, err := w.downloadSource(ctx, job)
	if err != nil {
		return fmt.Errorf("failed to download source: %w", err)
	}
	defer cleanup()

	w.queue.UpdateProgress(ctx, job.ID.String(), 30)

	// Step 2: Run analysis in sandbox
	var result *irv1.AnalysisResult
	err = w.sandbox.Execute(ctx, func() error {
		var analyzeErr error
		result, analyzeErr = w.analyzer.Analyze(ctx, tempDir)
		return analyzeErr
	})
	if err != nil {
		if err == sandbox.ErrTimeout {
			return fmt.Errorf("analysis timed out")
		}
		return fmt.Errorf("analysis failed: %w", err)
	}

	w.queue.UpdateProgress(ctx, job.ID.String(), 70)

	// Step 3: Store results in Neo4j
	if err := w.neo4j.WriteIRWithProgress(ctx, job.ProjectID.String(), result, func(progress neo4jclient.WriteProgress) {
		w.queue.UpdateProgress(ctx, job.ID.String(), graphStageProgress(progress))
	}); err != nil {
		return fmt.Errorf("failed to write to Neo4j: %w", err)
	}

	w.queue.UpdateProgress(ctx, job.ID.String(), 100)

	return nil
}

func graphStageProgress(progress neo4jclient.WriteProgress) int {
	switch progress.Stage {
	case neo4jclient.WriteStageClear:
		return interpolateProgress(progress.Completed, progress.Total, 71, 72)
	case neo4jclient.WriteStageNodes:
		return interpolateProgress(progress.Completed, progress.Total, 73, 84)
	case neo4jclient.WriteStageEdges:
		return interpolateProgress(progress.Completed, progress.Total, 85, 99)
	default:
		return 70
	}
}

func interpolateProgress(completed, total, minValue, maxValue int) int {
	if total <= 0 {
		return minValue
	}
	ratio := float64(completed) / float64(total)
	value := float64(minValue) + ratio*float64(maxValue-minValue)
	return min(maxValue, max(minValue, int(math.Round(value))))
}

// downloadSource downloads the source code from S3 and extracts it.
func (w *Worker) downloadSource(ctx context.Context, job *models.Job) (string, func(), error) {
	// Create temp directory
	tempDir, err := os.MkdirTemp("", fmt.Sprintf("job-%s-*", job.ID))
	if err != nil {
		return "", nil, fmt.Errorf("failed to create temp dir: %w", err)
	}

	cleanup := func() {
		os.RemoveAll(tempDir)
	}

	// Determine the object key for the uploaded source
	objectKey := s3.GenerateProjectSourcePath(job.ProjectID.String())

	// Download from S3
	zipPath := fmt.Sprintf("%s/source.zip", tempDir)
	if err := w.s3.DownloadToFile(ctx, objectKey, zipPath); err != nil {
		cleanup()
		return "", nil, fmt.Errorf("failed to download from S3: %w", err)
	}

	// Extract the zip file
	extractDir := fmt.Sprintf("%s/source", tempDir)
	if err := extractZip(zipPath, extractDir); err != nil {
		cleanup()
		return "", nil, fmt.Errorf("failed to extract zip: %w", err)
	}

	return extractDir, cleanup, nil
}
