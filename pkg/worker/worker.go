// Package worker provides the core worker loop for processing analysis jobs.
package worker

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"os"
	"os/signal"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	analyzerpkg "github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/graded"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/inventory"
	"github.com/quboliu/code-scalpel/backend/pkg/coordination"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"gorm.io/gorm"
)

const (
	// PollInterval is the time between job polling attempts when no jobs are available
	PollInterval = 5 * time.Second
	// HeartbeatInterval is the time between heartbeat updates
	HeartbeatInterval = 30 * time.Second
	// RecoveryInterval is the time between stale job recovery runs
	RecoveryInterval = 1 * time.Minute
)

var recoveryExcludedJobTypes = []models.JobType{
	models.JobTypeArtifactEnrich,
	models.JobTypeArtifactLexicon,
	models.JobTypeArtifactProfile,
	models.JobTypeArtifactDiagram,
	models.JobTypeHookExecute,
}

// Analyzer defines the interface for language-specific code analysis.
type Analyzer interface {
	// Analyze performs code analysis on the given directory and returns an IR result.
	Analyze(ctx context.Context, targetDir string) (*irv1.AnalysisResult, error)
}

// OptionsAnalyzer extends Analyzer with per-job options support.
type OptionsAnalyzer interface {
	Analyzer
	AnalyzeWithOptions(ctx context.Context, targetDir string, options json.RawMessage) (*irv1.AnalysisResult, error)
}

// InsightsPrebuilder builds graph insight snapshots for a project in background.
type InsightsPrebuilder interface {
	PrebuildProjectInsights(ctx context.Context, projectID uuid.UUID) error
}

// LayoutPrecomputer builds deterministic graph layout coordinates for a project.
type LayoutPrecomputer interface {
	ComputeProjectLayout(ctx context.Context, projectID uuid.UUID, analysisVersion string) error
}

type IncrementalLayoutPrecomputer interface {
	ComputeProjectLayoutIncremental(ctx context.Context, projectID uuid.UUID, analysisVersion string, stats *neo4jclient.IncrementalWriteStats) error
}

// ArtifactDispatcher 在分析成功后派发四产物轨（ADR 0020）。
type ArtifactDispatcher interface {
	Dispatch(ctx context.Context, projectID uuid.UUID, analysisVersion string) error
}

type graphClient interface {
	WriteIRIncremental(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(neo4jclient.WriteProgress)) (*neo4jclient.IncrementalWriteStats, error)
	GetLatestSnapshotVersion(ctx context.Context, projectID string) (int, error)
	CreateSnapshot(ctx context.Context, snap *neo4jclient.Snapshot) error
}

type scopedGraphClient interface {
	WriteIRIncrementalScoped(ctx context.Context, projectID string, result *irv1.AnalysisResult, scope neo4jclient.WriteScope, report func(neo4jclient.WriteProgress)) (*neo4jclient.IncrementalWriteStats, error)
}

// Worker processes analysis jobs from the task queue.
type Worker struct {
	cfg                    config.WorkerConfig
	db                     *gorm.DB
	sqlDB                  *sql.DB
	queue                  *queue.Queue
	s3                     *s3.Client
	neo4j                  graphClient
	analyzer               Analyzer
	engineFlags            analyzerpkg.EngineFlags
	registry               *analyzerpkg.Registry
	runner                 sandbox.AnalysisRunner
	language               string
	graphWriteLimiter      *coordination.GraphWriteLimiter
	insightsPrebuilder     InsightsPrebuilder
	artifactDispatcher     ArtifactDispatcher
	eventPublisher         events.Publisher
	insightsBuildOnSuccess bool
	insightsBuildTimeout   time.Duration
	insightsPrebuildSem    chan struct{}
	layoutPrecomputer      LayoutPrecomputer
	layoutBuildOnSuccess   bool
	layoutBuildTimeout     time.Duration
	layoutPrebuildSem      chan struct{}
	layoutChangeStats      sync.Map
	embeddingGenerator     EmbeddingGenerator
	queueListener          *queue.Listener
	poolMinWorkers         int
	poolMaxWorkers         int
	poolScaleInterval      time.Duration
	logger                 *slog.Logger
	poolMu                 sync.Mutex
	workers                map[int]*pooledWorker
	nextWorkerID           int
	busyWorkers            int64
	wg                     sync.WaitGroup

	executeJobLegacyFunc         func(context.Context, *models.Job) error
	executeDeepEnrichmentFunc    func(context.Context, *models.Job) error
	acquireProjectLockFunc       func(context.Context, *sql.Conn, uuid.UUID) error
	releaseProjectLockFunc       func(context.Context, *sql.Conn, uuid.UUID) error
	startLockHeartbeatFunc       func(context.Context, *sql.Conn, uuid.UUID) context.CancelFunc
	closeProjectConnFunc         func(*sql.Conn) error
	downloadSourceFunc           func(context.Context, *models.Job) (string, func(), error)
	runAnalyzerFunc              func(context.Context, string, *models.Job) (*irv1.AnalysisResult, error)
	runAnalyzerWithMetadataFunc  func(context.Context, string, *models.Job) (*irv1.AnalysisResult, analyzerpkg.RunMetadata, error)
	computeFingerprintsForIRFunc func(context.Context, string, *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error)
}

type pooledWorker struct {
	id       int
	stopCh   chan struct{}
	stopping bool
}

// EmbeddingGenerator abstracts embedding generation so the worker
// does not depend on the full generation package.
type EmbeddingGenerator interface {
	// GenerateAndStore creates embeddings for all unembedded entities in a project.
	GenerateAndStore(ctx context.Context, projectID string) (int, error)
}

// Config holds the worker configuration.
type Config struct {
	WorkerConfig             config.WorkerConfig
	DB                       *gorm.DB
	Queue                    *queue.Queue
	S3                       *s3.Client
	Neo4j                    graphClient
	Analyzer                 Analyzer
	EngineFlags              analyzerpkg.EngineFlags
	Registry                 *analyzerpkg.Registry
	AnalysisRunner           sandbox.AnalysisRunner
	SandboxConfig            config.SandboxConfig
	Language                 string
	GraphWriteLimiter        *coordination.GraphWriteLimiter
	InsightsPrebuilder       InsightsPrebuilder
	ArtifactDispatcher       ArtifactDispatcher
	EventPublisher           events.Publisher
	InsightsBuildOnSuccess   bool
	InsightsBuildTimeout     time.Duration
	InsightsBuildConcurrency int
	LayoutPrecomputer        LayoutPrecomputer
	LayoutBuildOnSuccess     bool
	LayoutBuildTimeout       time.Duration
	LayoutBuildConcurrency   int
	EmbeddingGenerator       EmbeddingGenerator // Optional: auto-embed after analysis
	QueueListener            *queue.Listener
	PoolMinWorkers           int
	PoolMaxWorkers           int
	PoolScaleInterval        time.Duration
	IncrementalEnabled       bool
	Logger                   *slog.Logger
}

// New creates a new Worker instance.
func New(cfg Config) *Worker {
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}

	poolMin := cfg.PoolMinWorkers
	poolMax := cfg.PoolMaxWorkers
	if poolMin < 1 {
		poolMin = 1
	}
	if poolMax < poolMin {
		poolMax = poolMin
	}
	scaleInterval := cfg.PoolScaleInterval
	if scaleInterval <= 0 {
		scaleInterval = 5 * time.Second
	}
	insightsBuildTimeout := cfg.InsightsBuildTimeout
	if insightsBuildTimeout <= 0 {
		insightsBuildTimeout = 45 * time.Second
	}
	insightsBuildConcurrency := cfg.InsightsBuildConcurrency
	if insightsBuildConcurrency < 1 {
		insightsBuildConcurrency = 1
	}
	layoutBuildTimeout := cfg.LayoutBuildTimeout
	if layoutBuildTimeout <= 0 {
		layoutBuildTimeout = 5 * time.Minute
	}
	layoutBuildConcurrency := cfg.LayoutBuildConcurrency
	if layoutBuildConcurrency < 1 {
		layoutBuildConcurrency = 1
	}
	workerCfg := cfg.WorkerConfig
	if cfg.IncrementalEnabled {
		workerCfg.IncrementalEnabled = true
	}
	registry := cfg.Registry
	if registry == nil {
		registry = analyzerpkg.DefaultRegistry
	}
	runner := cfg.AnalysisRunner
	if runner == nil {
		runner = sandbox.MustNew(cfg.SandboxConfig, sandbox.NewOptions{
			Registry: registry,
			Logger:   logger,
		})
	}
	logger.Info("analysis runner initialized", "mode", runner.Mode())

	var sqlDB *sql.DB
	if cfg.DB != nil {
		db, err := cfg.DB.DB()
		if err != nil {
			logger.Warn("failed to unwrap worker postgres DB", "error", err)
		} else {
			sqlDB = db
		}
	}

	return &Worker{
		cfg:                    workerCfg,
		db:                     cfg.DB,
		sqlDB:                  sqlDB,
		queue:                  cfg.Queue,
		s3:                     cfg.S3,
		neo4j:                  cfg.Neo4j,
		analyzer:               cfg.Analyzer,
		engineFlags:            cfg.EngineFlags,
		registry:               registry,
		runner:                 runner,
		language:               cfg.Language,
		graphWriteLimiter:      cfg.GraphWriteLimiter,
		insightsPrebuilder:     cfg.InsightsPrebuilder,
		artifactDispatcher:     cfg.ArtifactDispatcher,
		eventPublisher:         cfg.EventPublisher,
		insightsBuildOnSuccess: cfg.InsightsBuildOnSuccess,
		insightsBuildTimeout:   insightsBuildTimeout,
		insightsPrebuildSem:    make(chan struct{}, insightsBuildConcurrency),
		layoutPrecomputer:      cfg.LayoutPrecomputer,
		layoutBuildOnSuccess:   cfg.LayoutBuildOnSuccess,
		layoutBuildTimeout:     layoutBuildTimeout,
		layoutPrebuildSem:      make(chan struct{}, layoutBuildConcurrency),
		embeddingGenerator:     cfg.EmbeddingGenerator,
		queueListener:          cfg.QueueListener,
		poolMinWorkers:         poolMin,
		poolMaxWorkers:         poolMax,
		poolScaleInterval:      scaleInterval,
		logger:                 logger,
		workers:                make(map[int]*pooledWorker),
	}
}

// Run starts the worker loop. It blocks until the context is canceled.
func (w *Worker) Run(ctx context.Context) error {
	w.logger.Info("worker starting",
		"language", w.language,
		"pool_min_workers", w.poolMinWorkers,
		"pool_max_workers", w.poolMaxWorkers,
		"pool_scale_interval", w.poolScaleInterval)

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
	go w.runAutoScaleLoop(ctx)

	w.poolMu.Lock()
	w.scaleToLocked(ctx, w.poolMinWorkers)
	w.poolMu.Unlock()

	<-ctx.Done()
	w.logger.Info("worker shutting down", "language", w.language)
	w.stopAllWorkers()
	w.wg.Wait()
	return nil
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
			requeued, failed, err := w.queue.RecoverStaleJobs(ctx, queue.RecoverStaleJobsOptions{
				Language:        w.language,
				ExcludeJobTypes: recoveryExcludedJobTypes,
			})
			if err != nil {
				w.logger.Error("failed to recover stale jobs", "error", err)
			} else if requeued > 0 || failed > 0 {
				w.logger.Info("recovered stale jobs",
					"requeued", requeued,
					"failed_exhausted", failed)
			}
		}
	}
}

// processNextJob attempts to claim and process a single job.
func (w *Worker) processNextJob(ctx context.Context) (bool, error) {
	// Try to get a job
	job, err := w.queue.Dequeue(ctx, w.language)
	if err != nil {
		return false, fmt.Errorf("failed to dequeue job: %w", err)
	}

	if job == nil {
		// No jobs available
		return false, nil
	}

	// Track job metrics
	start := time.Now()
	metrics.JobsInProgress.Inc()
	defer metrics.JobsInProgress.Dec()
	w.adjustBusyWorkers(1)
	defer w.adjustBusyWorkers(-1)

	w.logger.Info("processing job",
		"job_id", job.ID,
		"project_id", job.ProjectID,
		"job_type", job.JobType,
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
			if markErr := w.queue.MarkFailed(ctx, job.ID.String(), fmt.Sprintf("max retries exceeded: %v", err)); markErr != nil {
				return true, fmt.Errorf("failed to mark job as failed: %w", markErr)
			}
		} else {
			// Mark as pending for retry
			metrics.JobRetries.WithLabelValues(w.language).Inc()
			if updateErr := w.queue.UpdateStatus(ctx, job.ID.String(), models.JobStatusPending, err.Error()); updateErr != nil {
				return true, fmt.Errorf("failed to mark job pending for retry: %w", updateErr)
			}
		}
		return true, nil
	}

	// Mark as successful
	if err := w.queue.MarkSuccess(ctx, job.ID.String()); err != nil {
		return true, fmt.Errorf("failed to mark job as success: %w", err)
	}
	completedJob := job
	if refreshed, err := w.queue.GetJob(ctx, job.ID.String()); err != nil {
		w.logger.Warn("failed to reload completed job for post-success hooks",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"error", err)
	} else {
		completedJob = refreshed
	}
	// 通知 API Server 失效对应项目缓存
	w.queue.NotifyJobCompleted(ctx, job.ProjectID.String())
	w.publishAnalysisCompleted(completedJob)
	w.triggerDeepEnrichment(completedJob)
	w.triggerInsightsPrebuild(completedJob)
	w.triggerLayoutPrecompute(completedJob)
	w.triggerArtifactDispatch(completedJob)
	w.triggerEmbeddingGeneration(completedJob)

	// Record success metrics
	metrics.JobsProcessedTotal.WithLabelValues("success", w.language).Inc()
	metrics.JobDuration.WithLabelValues(w.language).Observe(time.Since(start).Seconds())

	w.logger.Info("job completed successfully", "job_id", job.ID)
	return true, nil
}

func (w *Worker) publishAnalysisCompleted(job *models.Job) {
	if !isPrimaryCodeAnalysisJob(job) {
		return
	}
	payload := map[string]any{
		"job_id":     job.ID.String(),
		"project_id": job.ProjectID.String(),
		"language":   job.Language,
		"job_type":   string(job.JobType),
	}
	if job.CompletedAt != nil {
		payload["completed_at"] = job.CompletedAt.UTC().Format(time.RFC3339Nano)
	}
	events.PublishBestEffort(context.Background(), w.eventPublisher, w.logger, events.Event{
		Type:    events.TypeAnalysisCompleted,
		Payload: payload,
	})
}

func (w *Worker) triggerInsightsPrebuild(job *models.Job) {
	// layout_rebuild job 本身只是重算布局、不是分析，跳过所有分析后置钩子。
	if !isPrimaryCodeAnalysisJob(job) {
		return
	}
	if !w.insightsBuildOnSuccess || w.insightsPrebuilder == nil {
		return
	}

	select {
	case w.insightsPrebuildSem <- struct{}{}:
	default:
		metrics.GraphInsightsPrebuildTotal.WithLabelValues(w.language, "skipped").Inc()
		w.logger.Info("skipping graph insights prebuild due to concurrency limit",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", w.language)
		return
	}

	go func(jobID, projectID uuid.UUID) {
		defer func() { <-w.insightsPrebuildSem }()

		ctx, cancel := context.WithTimeout(context.Background(), w.insightsBuildTimeout)
		defer cancel()

		if err := w.insightsPrebuilder.PrebuildProjectInsights(ctx, projectID); err != nil {
			metrics.GraphInsightsPrebuildTotal.WithLabelValues(w.language, "error").Inc()
			w.logger.Warn("graph insights prebuild failed",
				"job_id", jobID,
				"project_id", projectID,
				"language", w.language,
				"error", err)
			return
		}

		metrics.GraphInsightsPrebuildTotal.WithLabelValues(w.language, "success").Inc()
		w.logger.Info("graph insights prebuild completed",
			"job_id", jobID,
			"project_id", projectID,
			"language", w.language)
	}(job.ID, job.ProjectID)
}

func (w *Worker) triggerLayoutPrecompute(job *models.Job) {
	// layout_rebuild job 已经完成布局，绝不二次触发布局（否则自我循环）。
	if !isPrimaryCodeAnalysisJob(job) {
		return
	}
	if !w.layoutBuildOnSuccess || w.layoutPrecomputer == nil {
		return
	}
	version := jobAnalysisVersion(job)
	if version == "" {
		metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "skipped").Inc()
		w.logger.Warn("skipping graph layout precompute because completed_at is missing",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", w.language)
		return
	}

	select {
	case w.layoutPrebuildSem <- struct{}{}:
	default:
		metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "skipped").Inc()
		w.logger.Info("skipping graph layout precompute due to concurrency limit",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", w.language)
		return
	}

	var writeStats *neo4jclient.IncrementalWriteStats
	if v, ok := w.layoutChangeStats.LoadAndDelete(job.ID); ok {
		writeStats, _ = v.(*neo4jclient.IncrementalWriteStats)
	}

	go func(jobID, projectID uuid.UUID, analysisVersion string, stats *neo4jclient.IncrementalWriteStats) {
		defer func() { <-w.layoutPrebuildSem }()

		ctx, cancel := context.WithTimeout(context.Background(), w.layoutBuildTimeout)
		defer cancel()

		var err error
		if stats != nil {
			if incremental, ok := w.layoutPrecomputer.(IncrementalLayoutPrecomputer); ok {
				err = incremental.ComputeProjectLayoutIncremental(ctx, projectID, analysisVersion, stats)
			} else {
				err = w.layoutPrecomputer.ComputeProjectLayout(ctx, projectID, analysisVersion)
			}
		} else {
			err = w.layoutPrecomputer.ComputeProjectLayout(ctx, projectID, analysisVersion)
		}
		if err != nil {
			metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "error").Inc()
			w.logger.Warn("graph layout precompute failed",
				"job_id", jobID,
				"project_id", projectID,
				"analysis_version", analysisVersion,
				"language", w.language,
				"error", err)
			return
		}

		metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "success").Inc()
		w.logger.Info("graph layout precompute completed",
			"job_id", jobID,
			"project_id", projectID,
			"analysis_version", analysisVersion,
			"language", w.language)
	}(job.ID, job.ProjectID, version, writeStats)
}

func jobAnalysisVersion(job *models.Job) string {
	if job == nil || job.CompletedAt == nil {
		return ""
	}
	return job.CompletedAt.UTC().Format(time.RFC3339Nano)
}

func (w *Worker) triggerArtifactDispatch(job *models.Job) {
	if !isPrimaryCodeAnalysisJob(job) {
		return
	}
	if w.artifactDispatcher == nil {
		return
	}

	go func(jobID, projectID uuid.UUID) {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		if err := w.artifactDispatcher.Dispatch(ctx, projectID, jobID.String()); err != nil {
			w.logger.Warn("artifact dispatch failed",
				"job_id", jobID,
				"project_id", projectID,
				"analysis_version", jobID.String(),
				"error", err)
			return
		}
		w.logger.Info("artifact dispatch completed",
			"job_id", jobID,
			"project_id", projectID,
			"analysis_version", jobID.String())
	}(job.ID, job.ProjectID)
}

func (w *Worker) triggerDeepEnrichment(job *models.Job) {
	if !w.shouldEnqueueDeepEnrichment(job) {
		return
	}
	if err := w.enqueueDeepEnrichmentJob(context.Background(), job); err != nil {
		w.logger.Warn("deep enrichment enqueue failed",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", job.Language,
			"error", err)
		return
	}
	w.logger.Info("deep enrichment queued",
		"baseline_job_id", job.ID,
		"project_id", job.ProjectID,
		"language", job.Language)
}

func (w *Worker) shouldEnqueueDeepEnrichment(job *models.Job) bool {
	if w == nil || w.db == nil || job == nil {
		return false
	}
	if !isPrimaryCodeAnalysisJob(job) || !w.engineFlags.JoernEngine {
		return false
	}
	return supportsDeepEnrichmentLanguage(job.Language)
}

func supportsDeepEnrichmentLanguage(language string) bool {
	switch strings.ToLower(strings.TrimSpace(language)) {
	case analyzerpkg.LanguageC, analyzerpkg.LanguageCpp, analyzerpkg.LanguageRust, analyzerpkg.LanguagePython:
		return true
	default:
		return false
	}
}

func (w *Worker) enqueueDeepEnrichmentJob(ctx context.Context, baseline *models.Job) error {
	if baseline == nil {
		return fmt.Errorf("baseline job is nil")
	}
	language := strings.ToLower(strings.TrimSpace(baseline.Language))
	if language == "" {
		return fmt.Errorf("baseline job language is empty")
	}

	duplicateQuery := w.db.WithContext(ctx).
		Where("project_id = ? AND language = ? AND job_type = ?",
			baseline.ProjectID, language, models.JobTypeCodeAnalysisDeepEnrich)
	if strings.TrimSpace(baseline.CommitHash) != "" {
		duplicateQuery = duplicateQuery.Where("commit_hash = ?", baseline.CommitHash)
	}
	duplicateQuery = duplicateQuery.Where("status IN ?", []models.JobStatus{
		models.JobStatusPending,
		models.JobStatusProcessing,
		models.JobStatusSuccess,
	})

	var duplicate models.Job
	err := duplicateQuery.Order("created_at DESC").First(&duplicate).Error
	if err == nil {
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	options, err := json.Marshal(map[string]string{
		"mode":            "deep_enrichment",
		"baseline_job_id": baseline.ID.String(),
	})
	if err != nil {
		return err
	}

	deepJob := models.Job{
		ID:          uuid.New(),
		ProjectID:   baseline.ProjectID,
		Status:      models.JobStatusPending,
		JobType:     models.JobTypeCodeAnalysisDeepEnrich,
		Priority:    models.PriorityDeepEnrichment,
		QueueLane:   models.JobQueueLaneBatch,
		MaxAttempts: 1,
		Language:    language,
		CommitHash:  baseline.CommitHash,
		Options:     string(options),
	}
	if err := w.db.WithContext(ctx).Create(&deepJob).Error; err != nil {
		return err
	}
	if w.queue != nil {
		w.queue.NotifyJobReady(ctx, language)
	}
	return nil
}

func (w *Worker) triggerEmbeddingGeneration(job *models.Job) {
	if !isPrimaryCodeAnalysisJob(job) {
		return
	}
	if w.embeddingGenerator == nil {
		return
	}

	go func(jobID, projectID uuid.UUID) {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()

		count, err := w.embeddingGenerator.GenerateAndStore(ctx, projectID.String())
		if err != nil {
			w.logger.Warn("embedding generation failed (non-critical)",
				"job_id", jobID,
				"project_id", projectID,
				"error", err)
			return
		}
		if count > 0 {
			w.logger.Info("embedding generation completed",
				"job_id", jobID,
				"project_id", projectID,
				"entities_embedded", count)
		}
	}(job.ID, job.ProjectID)
}

func isPrimaryCodeAnalysisJob(job *models.Job) bool {
	return job != nil && job.JobType == models.JobTypeCodeAnalysis
}

func isDeepEnrichmentJob(job *models.Job) bool {
	return job != nil && job.JobType == models.JobTypeCodeAnalysisDeepEnrich
}

func (w *Worker) runAutoScaleLoop(ctx context.Context) {
	ticker := time.NewTicker(w.poolScaleInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			w.reconcilePool(ctx)
		}
	}
}

func (w *Worker) reconcilePool(ctx context.Context) {
	pending, err := w.queue.PendingCount(ctx, w.language)
	if err != nil {
		w.logger.Warn("failed to read pending queue depth", "language", w.language, "error", err)
		return
	}

	metrics.JobQueueDepth.WithLabelValues(w.language).Set(float64(pending))

	busy := int(atomic.LoadInt64(&w.busyWorkers))
	target := pending + busy
	if target < w.poolMinWorkers {
		target = w.poolMinWorkers
	}
	if target > w.poolMaxWorkers {
		target = w.poolMaxWorkers
	}
	metrics.WorkerPoolTarget.WithLabelValues(w.language).Set(float64(target))

	w.poolMu.Lock()
	defer w.poolMu.Unlock()
	w.scaleToLocked(ctx, target)
}

func (w *Worker) scaleToLocked(ctx context.Context, target int) {
	effective := w.effectiveWorkerCountLocked()
	switch {
	case target > effective:
		for i := 0; i < target-effective; i++ {
			w.startWorkerLocked(ctx)
		}
	case target < effective:
		w.markWorkersForStopLocked(effective - target)
	}
}

func (w *Worker) startWorkerLocked(ctx context.Context) {
	w.nextWorkerID++
	pw := &pooledWorker{
		id:     w.nextWorkerID,
		stopCh: make(chan struct{}),
	}
	w.workers[pw.id] = pw
	metrics.WorkerPoolSize.WithLabelValues(w.language).Set(float64(len(w.workers)))
	w.wg.Add(1)
	w.logger.Info("worker pool scaled up",
		"language", w.language,
		"worker_id", pw.id,
		"pool_size", len(w.workers))
	go w.workerLoop(ctx, pw)
}

func (w *Worker) markWorkersForStopLocked(count int) {
	for _, pw := range w.workers {
		if count == 0 {
			return
		}
		if pw.stopping {
			continue
		}
		pw.stopping = true
		close(pw.stopCh)
		count--
		w.logger.Info("worker pool scaled down",
			"language", w.language,
			"worker_id", pw.id,
			"target_pool_size", len(w.workers)-1)
	}
}

func (w *Worker) stopAllWorkers() {
	w.poolMu.Lock()
	defer w.poolMu.Unlock()
	for _, pw := range w.workers {
		if pw.stopping {
			continue
		}
		pw.stopping = true
		close(pw.stopCh)
	}
}

func (w *Worker) workerLoop(ctx context.Context, pw *pooledWorker) {
	defer w.unregisterWorker(pw.id)
	defer w.wg.Done()

	for {
		select {
		case <-ctx.Done():
			return
		case <-pw.stopCh:
			return
		default:
		}

		processed, err := w.processNextJob(ctx)
		if err != nil {
			w.logger.Error("error processing job", "language", w.language, "worker_id", pw.id, "error", err)
		}

		if processed {
			continue
		}

		// 无任务时等待：优先使用 LISTEN/NOTIFY，30s 超时兜底
		w.waitForWork(ctx, pw)
	}
}

// waitForWork blocks until new work is available or the worker is stopped.
// Uses PostgreSQL LISTEN/NOTIFY when available, falls back to polling.
func (w *Worker) waitForWork(ctx context.Context, pw *pooledWorker) {
	if w.queueListener != nil {
		// 使用 LISTEN/NOTIFY 广播通道等待，30s 超时兜底
		select {
		case <-ctx.Done():
		case <-pw.stopCh:
		case <-w.queueListener.WaitChan():
		case <-time.After(30 * time.Second):
		}
		return
	}

	// 回退到固定间隔轮询
	select {
	case <-ctx.Done():
	case <-pw.stopCh:
	case <-time.After(PollInterval):
	}
}

func (w *Worker) unregisterWorker(workerID int) {
	w.poolMu.Lock()
	defer w.poolMu.Unlock()
	delete(w.workers, workerID)
	metrics.WorkerPoolSize.WithLabelValues(w.language).Set(float64(len(w.workers)))
}

func (w *Worker) effectiveWorkerCountLocked() int {
	count := 0
	for _, pw := range w.workers {
		if pw.stopping {
			continue
		}
		count++
	}
	return count
}

func (w *Worker) adjustBusyWorkers(delta int64) {
	current := atomic.AddInt64(&w.busyWorkers, delta)
	metrics.WorkerPoolBusy.WithLabelValues(w.language).Set(float64(current))
}

func (w *Worker) analyzerForJob(job *models.Job) Analyzer {
	if w == nil || w.analyzer == nil {
		return nil
	}
	lang := w.language
	if job != nil && strings.TrimSpace(job.Language) != "" {
		lang = strings.TrimSpace(job.Language)
	}
	if lang == "" {
		if languageAnalyzer, ok := w.analyzer.(interface{ Language() string }); ok {
			lang = languageAnalyzer.Language()
		}
	}
	if resolved := analyzerpkg.Resolve(w.registry, lang, w.engineFlagsForJob(job)); resolved != nil {
		if isDeepEnrichmentJob(job) {
			return resolved
		}
		return graded.Wrap(resolved, lang)
	}
	if az, ok := w.analyzer.(analyzerpkg.Analyzer); ok {
		if isDeepEnrichmentJob(job) {
			return az
		}
		return graded.Wrap(az, lang)
	}
	return w.analyzer
}

func (w *Worker) reconcileJobLanguageWithSource(ctx context.Context, job *models.Job, sourceDir string) error {
	if w == nil || job == nil || !isPrimaryCodeAnalysisJob(job) {
		return nil
	}
	current := strings.ToLower(strings.TrimSpace(job.Language))
	if current == "" || current == analyzerpkg.LanguagePolyglot {
		return nil
	}
	detected, err := detectPrimarySourceLanguage(sourceDir)
	if err != nil {
		return fmt.Errorf("detect source language: %w", err)
	}
	if detected == "" || detected == current {
		return nil
	}
	if analyzerpkg.Resolve(w.registry, detected, w.engineFlagsForJob(job)) == nil {
		w.logger.Warn("detected source language has no analyzer; keeping queued language",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"queued_language", current,
			"detected_language", detected)
		return nil
	}

	w.logger.Info("reconciled analysis language from source inventory",
		"job_id", job.ID,
		"project_id", job.ProjectID,
		"queued_language", current,
		"detected_language", detected)
	job.Language = detected
	if w.db == nil {
		return nil
	}
	if err := w.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", job.ID).
		Update("language", detected).Error; err != nil {
		return fmt.Errorf("update job language: %w", err)
	}
	if err := w.db.WithContext(ctx).Model(&models.Project{}).
		Where("id = ?", job.ProjectID).
		Update("language", detected).Error; err != nil {
		return fmt.Errorf("update project language: %w", err)
	}
	return nil
}

func detectPrimarySourceLanguage(sourceDir string) (string, error) {
	inv, err := inventory.Scan(sourceDir)
	if err != nil {
		return "", err
	}
	return strings.ToLower(strings.TrimSpace(inv.PrimaryLanguage)), nil
}

func (w *Worker) engineFlagsForJob(job *models.Job) analyzerpkg.EngineFlags {
	if w == nil {
		return analyzerpkg.EngineFlags{}
	}
	flags := w.engineFlags
	if !isDeepEnrichmentJob(job) {
		flags.JoernEngine = false
	}
	return flags
}

func (w *Worker) analysisRequestForJob(sourceDir string, job *models.Job) sandbox.AnalysisRequest {
	language := w.language
	jobID := ""
	projectID := ""
	var options json.RawMessage
	if job != nil {
		if strings.TrimSpace(job.Language) != "" {
			language = strings.TrimSpace(job.Language)
		}
		jobID = job.ID.String()
		projectID = job.ProjectID.String()
		if strings.TrimSpace(job.Options) != "" {
			options = json.RawMessage(job.Options)
		}
	}
	flags := w.engineFlagsForJob(job)
	return sandbox.AnalysisRequest{
		Language:    language,
		RootDir:     sourceDir,
		Options:     options,
		JobID:       jobID,
		ProjectID:   projectID,
		EngineFlags: flags,
	}
}

func workerAnalysisError(err error) error {
	switch {
	case errors.Is(err, sandbox.ErrTimeout):
		return fmt.Errorf("analysis timed out")
	case errors.Is(err, sandbox.ErrResourceLimit):
		return fmt.Errorf("analysis resource limit exceeded: %w", err)
	case errors.Is(err, sandbox.ErrRunnerCrashed):
		return fmt.Errorf("analyzer crashed: %w", err)
	case errors.Is(err, sandbox.ErrAnalyzerNotFound):
		return fmt.Errorf("analyzer not configured: %w", err)
	default:
		return fmt.Errorf("analysis failed: %w", err)
	}
}

func (w *Worker) analysisRunner() sandbox.AnalysisRunner {
	if w != nil && w.runner != nil {
		return w.runner
	}
	registry := analyzerpkg.DefaultRegistry
	if w != nil && w.registry != nil {
		registry = w.registry
	}
	var logger *slog.Logger
	if w != nil {
		logger = w.logger
	}
	return sandbox.NewInProcessRunner(registry, logger)
}

func (w *Worker) writeIRIncrementalForJob(ctx context.Context, job *models.Job, result *irv1.AnalysisResult, report func(neo4jclient.WriteProgress)) (*neo4jclient.IncrementalWriteStats, error) {
	if w == nil || w.neo4j == nil {
		return nil, fmt.Errorf("neo4j client is nil")
	}
	if job == nil {
		return nil, fmt.Errorf("job is nil")
	}
	scope, scopedWrite := graphWriteScope(job, result)
	if scopedWrite {
		if scoped, ok := w.neo4j.(scopedGraphClient); ok {
			return scoped.WriteIRIncrementalScoped(ctx, job.ProjectID.String(), result, scope, report)
		}
	}
	return w.neo4j.WriteIRIncremental(ctx, job.ProjectID.String(), result, report)
}

func graphWriteScope(job *models.Job, result *irv1.AnalysisResult) (neo4jclient.WriteScope, bool) {
	language := ""
	if result != nil {
		language = strings.ToLower(strings.TrimSpace(result.GetLanguage()))
	}
	if language == "" && job != nil {
		language = strings.ToLower(strings.TrimSpace(job.Language))
	}
	if language == "" || language == analyzerpkg.LanguagePolyglot || !hasExplicitAnalysisScope(result, language) {
		return neo4jclient.WriteScope{}, false
	}
	return neo4jclient.WriteScope{Language: language}, true
}

func hasExplicitAnalysisScope(result *irv1.AnalysisResult, language string) bool {
	if result == nil {
		return false
	}
	for _, node := range result.GetNodes() {
		if scopedProperties(node.GetProperties(), language) {
			return true
		}
	}
	for _, edge := range result.GetEdges() {
		if scopedProperties(edge.GetProperties(), language) {
			return true
		}
	}
	return false
}

func scopedProperties(props map[string]string, language string) bool {
	if strings.TrimSpace(props["analysis_scope"]) == "" {
		return false
	}
	if language == "" {
		return true
	}
	propLanguage := strings.ToLower(strings.TrimSpace(props["language"]))
	return propLanguage == "" || propLanguage == language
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
	// layout_rebuild job 不下源码、不跑分析器：直接用持有的 layoutPrecomputer
	// 按 analysis 版本重算布局（方案二，server 入队 → worker 执行）。
	if job.JobType == models.JobTypeLayoutRebuild {
		return w.executeLayoutRebuild(ctx, job)
	}
	if isDeepEnrichmentJob(job) {
		if w.executeDeepEnrichmentFunc != nil {
			return w.executeDeepEnrichmentFunc(ctx, job)
		}
		return w.AnalyzeDeepEnrichment(ctx, job)
	}
	if w.cfg.IncrementalEnabled {
		return w.AnalyzeWithFingerprint(ctx, job)
	}
	return w.executeJobLegacy(ctx, job)
}

// executeLayoutRebuild 处理 layout_rebuild job：仅重算并写回项目布局（含瓦片），
// 全程响应传入的 ctx（worker 关停/超时均可中断 ComputeProjectLayout）。
func (w *Worker) executeLayoutRebuild(ctx context.Context, job *models.Job) error {
	if w.layoutPrecomputer == nil {
		return fmt.Errorf("layout precomputer not configured; cannot run layout_rebuild job")
	}

	version := ""
	if job.Options != "" {
		var opts models.LayoutRebuildOptions
		if err := json.Unmarshal([]byte(job.Options), &opts); err != nil {
			return fmt.Errorf("failed to parse layout_rebuild options: %w", err)
		}
		version = opts.AnalysisVersion
	}
	if version == "" {
		// Options 缺失时回退：取该项目最新成功 code_analysis 的版本。
		resolved, err := w.latestCodeAnalysisVersion(ctx, job.ProjectID)
		if err != nil {
			return fmt.Errorf("failed to resolve analysis version for layout_rebuild: %w", err)
		}
		version = resolved
	}
	if version == "" {
		return fmt.Errorf("no successful code_analysis version available for layout_rebuild")
	}

	if err := w.queue.UpdateProgress(ctx, job.ID.String(), 10); err != nil {
		w.logger.Warn("failed to update layout_rebuild progress",
			"job_id", job.ID, "project_id", job.ProjectID, "error", err)
	}

	timeout := w.layoutBuildTimeout
	if timeout <= 0 {
		timeout = 5 * time.Minute
	}
	// 从传入 ctx 派生超时：既响应 worker 关停，也限制单次重建时长。
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	if err := w.layoutPrecomputer.ComputeProjectLayout(runCtx, job.ProjectID, version); err != nil {
		metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "error").Inc()
		return fmt.Errorf("layout_rebuild failed: %w", err)
	}

	metrics.GraphLayoutPrebuildTotal.WithLabelValues(w.language, "success").Inc()
	w.logger.Info("layout_rebuild completed",
		"job_id", job.ID, "project_id", job.ProjectID, "analysis_version", version)
	return nil
}

// latestCodeAnalysisVersion 返回该项目最新成功 code_analysis 的 completed_at
// （RFC3339Nano），无则返回空串。仅按 code_analysis 过滤，避免把 artifact/
// hook/layout_rebuild 这类后置 job 的完成时间误当作图谱版本。
func (w *Worker) latestCodeAnalysisVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	var job models.Job
	err := w.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ? AND status = ?",
			projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC").
		Limit(1).
		First(&job).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if job.CompletedAt == nil {
		return "", nil
	}
	return job.CompletedAt.UTC().Format(time.RFC3339Nano), nil
}

func (w *Worker) executeJobLegacy(ctx context.Context, job *models.Job) error {
	if w.executeJobLegacyFunc != nil {
		return w.executeJobLegacyFunc(ctx, job)
	}

	// Update progress: Starting
	if err := w.queue.UpdateProgress(ctx, job.ID.String(), 10); err != nil {
		return fmt.Errorf("failed to update progress: %w", err)
	}

	// Step 1: Download source code from S3
	tempDir, cleanup, err := w.downloadSource(ctx, job)
	if err != nil {
		return fmt.Errorf("failed to download source: %w", err)
	}
	defer cleanup()

	if err := w.reconcileJobLanguageWithSource(ctx, job, tempDir); err != nil {
		return err
	}

	if err := w.queue.UpdateProgress(ctx, job.ID.String(), 30); err != nil {
		return fmt.Errorf("failed to update progress: %w", err)
	}

	// Step 2: Run analysis through the configured runner.
	result, err := w.analysisRunner().Run(ctx, w.analysisRequestForJob(tempDir, job))
	if err != nil {
		return workerAnalysisError(err)
	}
	if err := validateAnalysisResult(job, result); err != nil {
		return err
	}

	if err := w.queue.UpdateProgress(ctx, job.ID.String(), 70); err != nil {
		return fmt.Errorf("failed to update progress: %w", err)
	}

	// Step 3: Store results in Neo4j
	if w.graphWriteLimiter != nil {
		waitStarted := time.Now()
		w.logger.Info("waiting for graph write permit",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", w.language)

		permit, err := w.graphWriteLimiter.Acquire(ctx, job.ProjectID)
		if err != nil {
			return fmt.Errorf("failed to acquire graph write permit: %w", err)
		}

		waitSeconds := time.Since(waitStarted).Seconds()
		metrics.GraphWriteWaitDuration.WithLabelValues(w.language).Observe(waitSeconds)
		metrics.GraphWriteSlotsHeld.WithLabelValues(w.language).Inc()
		w.logger.Info("acquired graph write permit",
			"job_id", job.ID,
			"project_id", job.ProjectID,
			"language", w.language,
			"slot", permit.Slot(),
			"wait_seconds", waitSeconds)
		defer func() {
			releaseCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := permit.Release(releaseCtx); err != nil {
				w.logger.Warn("failed to release graph write permit",
					"job_id", job.ID,
					"slot", permit.Slot(),
					"error", err)
			}
			metrics.GraphWriteSlotsHeld.WithLabelValues(w.language).Dec()
			w.logger.Info("released graph write permit",
				"job_id", job.ID,
				"project_id", job.ProjectID,
				"language", w.language,
				"slot", permit.Slot())
		}()
	}

	projectIDStr := job.ProjectID.String()

	// Use incremental write to preserve history and enable version diffing.
	graphProgressReporter := newJobProgressReporter(w.queue, job.ID.String(), w.logger, 70)
	writeStats, err := w.writeIRIncrementalForJob(ctx, job, result, func(progress neo4jclient.WriteProgress) {
		graphProgressReporter.report(ctx, graphStageProgress(progress))
	})
	if err != nil {
		return fmt.Errorf("failed to write to Neo4j: %w", err)
	}

	// Create snapshot metadata
	latestVer, _ := w.neo4j.GetLatestSnapshotVersion(ctx, projectIDStr)
	snap := &neo4jclient.Snapshot{
		ID:              job.ID.String(), // reuse job ID as snapshot ID
		ProjectID:       projectIDStr,
		Version:         latestVer + 1,
		CommitHash:      result.GetCommitHash(),
		CreatedAt:       time.Now(),
		Status:          "active",
		NodeCount:       result.GetMetrics().GetTotalNodes(),
		EdgeCount:       result.GetMetrics().GetTotalEdges(),
		Language:        result.GetLanguage(),
		AnalyzerVersion: result.GetAnalyzerVersion(),
	}
	if writeStats != nil {
		snap.NodesAdded = writeStats.NodesAdded
		snap.NodesModified = writeStats.NodesModified
		snap.NodesRemoved = writeStats.NodesRemoved
	}
	if err := w.neo4j.CreateSnapshot(ctx, snap); err != nil {
		w.logger.Warn("failed to create snapshot metadata", "error", err)
	}

	if err := w.queue.UpdateProgress(ctx, job.ID.String(), 100); err != nil {
		return fmt.Errorf("failed to update progress: %w", err)
	}

	return nil
}

func validateAnalysisResult(job *models.Job, result *irv1.AnalysisResult) error {
	if !isPrimaryCodeAnalysisJob(job) {
		return nil
	}
	if result == nil {
		return fmt.Errorf("analysis produced nil result")
	}
	if semanticEntityCount(result) == 0 {
		return fmt.Errorf("analysis produced no semantic graph entities for language %q (files=%d, nodes=%d, edges=%d); refusing to mark code_analysis successful",
			result.GetLanguage(),
			result.GetMetrics().GetTotalFiles(),
			len(result.GetNodes()),
			len(result.GetEdges()))
	}
	return nil
}

func semanticEntityCount(result *irv1.AnalysisResult) int {
	if result == nil {
		return 0
	}
	count := 0
	for _, node := range result.GetNodes() {
		if node == nil {
			continue
		}
		switch node.GetType() {
		case irv1.NodeType_NODE_TYPE_UNSPECIFIED, irv1.NodeType_NODE_TYPE_FILE:
			continue
		default:
			count++
		}
	}
	return count
}

func graphStageProgress(progress neo4jclient.WriteProgress) int {
	switch progress.Stage {
	case neo4jclient.WriteStageClear:
		return interpolateProgress(progress.Completed, progress.Total, 71, 72)
	case neo4jclient.WriteStageNodes:
		return interpolateProgress(progress.Completed, progress.Total, 73, 84)
	case neo4jclient.WriteStageEdges:
		return interpolateProgress(progress.Completed, progress.Total, 85, 96)
	case neo4jclient.WriteStageDetect:
		return interpolateProgress(progress.Completed, progress.Total, 97, 99)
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

	// 解压上限来自配置，避免声明值作假的归档绕过单文件或总量限制。
	extractDir := fmt.Sprintf("%s/source", tempDir)
	if err := extractZip(zipPath, extractDir, ZipLimits{
		MaxTotalBytes: w.cfg.ZipMaxTotalBytes,
		MaxFiles:      w.cfg.ZipMaxFiles,
		MaxFileBytes:  w.cfg.ZipMaxFileBytes,
		MaxRatio:      w.cfg.ZipMaxRatio,
	}); err != nil {
		cleanup()
		return "", nil, fmt.Errorf("failed to extract zip: %w", err)
	}

	return extractDir, cleanup, nil
}
