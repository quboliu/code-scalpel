package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
)

const defaultPollInterval = 2 * time.Second

const (
	defaultMaxWorkers        = 4
	defaultHeartbeatInterval = 30 * time.Second
	defaultRecoveryInterval  = time.Minute
	defaultRetryBaseDelay    = 30 * time.Second
	defaultRetryMaxDelay     = 10 * time.Minute
)

var defaultTrackTimeouts = map[models.ArtifactTrack]time.Duration{
	models.ArtifactTrackEnrich:  30 * time.Minute,
	models.ArtifactTrackLexicon: 30 * time.Minute,
	models.ArtifactTrackProfile: 15 * time.Minute,
	models.ArtifactTrackDiagram: 10 * time.Minute,
}

type Processor struct {
	db                *gorm.DB
	handlers          map[models.ArtifactTrack]Handler
	pollInterval      time.Duration
	maxWorkers        int
	heartbeatInterval time.Duration
	recoveryInterval  time.Duration
	retryBaseDelay    time.Duration
	retryMaxDelay     time.Duration
	trackTimeouts     map[models.ArtifactTrack]time.Duration
	publisher         events.Publisher
	conclusions       *ConclusionMemoryWriter
	workerID          string
}

type ProcessorOptions struct {
	MaxWorkers        int
	PollInterval      time.Duration
	HeartbeatInterval time.Duration
	RecoveryInterval  time.Duration
	RetryBaseDelay    time.Duration
	RetryMaxDelay     time.Duration
	TrackTimeouts     map[models.ArtifactTrack]time.Duration
	WorkerID          string
}

func NewProcessor(db *gorm.DB, handlers map[models.ArtifactTrack]Handler) *Processor {
	return &Processor{
		db:                db,
		handlers:          handlers,
		pollInterval:      defaultPollInterval,
		maxWorkers:        defaultMaxWorkers,
		heartbeatInterval: defaultHeartbeatInterval,
		recoveryInterval:  defaultRecoveryInterval,
		retryBaseDelay:    defaultRetryBaseDelay,
		retryMaxDelay:     defaultRetryMaxDelay,
		trackTimeouts:     copyTrackTimeouts(defaultTrackTimeouts),
		workerID:          defaultWorkerID(),
	}
}

func (p *Processor) WithOptions(options ProcessorOptions) *Processor {
	if options.MaxWorkers > 0 {
		p.maxWorkers = options.MaxWorkers
	}
	if options.PollInterval > 0 {
		p.pollInterval = options.PollInterval
	}
	if options.HeartbeatInterval > 0 {
		p.heartbeatInterval = options.HeartbeatInterval
	}
	if options.RecoveryInterval > 0 {
		p.recoveryInterval = options.RecoveryInterval
	}
	if options.RetryBaseDelay > 0 {
		p.retryBaseDelay = options.RetryBaseDelay
	}
	if options.RetryMaxDelay > 0 {
		p.retryMaxDelay = options.RetryMaxDelay
	}
	if strings.TrimSpace(options.WorkerID) != "" {
		p.workerID = strings.TrimSpace(options.WorkerID)
	}
	if len(options.TrackTimeouts) > 0 {
		if p.trackTimeouts == nil {
			p.trackTimeouts = map[models.ArtifactTrack]time.Duration{}
		}
		for track, timeout := range options.TrackTimeouts {
			if timeout > 0 {
				p.trackTimeouts[track] = timeout
			}
		}
	}
	return p
}

func (p *Processor) WithEventPublisher(publisher events.Publisher) *Processor {
	p.publisher = publisher
	return p
}

func (p *Processor) WithMemoryStore(memory *memstore.Store) *Processor {
	p.conclusions = NewConclusionMemoryWriter(p.db, memory)
	return p
}

func (p *Processor) Start(ctx context.Context) {
	workers := p.maxWorkers
	if workers < 1 {
		workers = 1
	}
	for i := 0; i < workers; i++ {
		go p.Run(ctx)
	}
	go p.RunRecovery(ctx)
}

func (p *Processor) Run(ctx context.Context) {
	p.processAvailable(ctx)
	ticker := time.NewTicker(p.pollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			p.processAvailable(ctx)
		}
	}
}

func (p *Processor) RunRecovery(ctx context.Context) {
	ticker := time.NewTicker(p.recoveryInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			recovered, err := p.RecoverStale(ctx)
			if err != nil {
				slog.Error("artifact stale recovery failed", "error", err)
			} else if recovered > 0 {
				slog.Warn("artifact stale recovery reconciled jobs", "count", recovered)
			}
		}
	}
}

func (p *Processor) processAvailable(ctx context.Context) {
	for {
		job, ok, err := p.claimNextJob(ctx)
		if err != nil {
			slog.Error("failed to claim artifact job", "error", err)
			return
		}
		if !ok {
			return
		}
		if err := p.processJob(ctx, job); err != nil {
			slog.Error("artifact job processor error", "job_id", job.ID, "error", err)
		}
	}
}

func (p *Processor) claimNextJob(ctx context.Context) (models.Job, bool, error) {
	if err := ensureDB(p.db); err != nil {
		return models.Job{}, false, err
	}
	var claimed models.Job
	err := p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var job models.Job
		now := time.Now().UTC()
		err := tx.Model(&models.Job{}).
			Joins("JOIN artifact_runs ar ON ar.job_id = jobs.id").
			Where("jobs.status = ? AND jobs.job_type IN ?", models.JobStatusPending, artifactJobTypes()).
			Where("jobs.attempts < COALESCE(NULLIF(jobs.max_attempts, 0), ?)", queue.MaxAttempts).
			Where("(jobs.available_at IS NULL OR jobs.available_at <= ?)", now).
			Where(profileDependencyReadySQL(),
				models.JobTypeArtifactProfile,
				models.ArtifactTrackEnrich, models.ArtifactRunStatusSucceeded,
				models.ArtifactTrackLexicon, models.ArtifactRunStatusSucceeded,
			).
			Order("CASE WHEN jobs.queue_lane = '" + string(models.JobQueueLaneInteractive) + "' THEN 0 ELSE 1 END ASC").
			Order("jobs.priority ASC, jobs.created_at ASC").
			Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
			First(&job).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}

		if err := tx.Model(&models.Job{}).
			Where("id = ? AND status = ?", job.ID, models.JobStatusPending).
			Updates(map[string]any{
				"status":     models.JobStatusProcessing,
				"locked_at":  &now,
				"started_at": &now,
				"attempts":   gorm.Expr("attempts + 1"),
				"worker_id":  p.workerID,
			}).Error; err != nil {
			return err
		}
		return tx.First(&claimed, "id = ?", job.ID).Error
	})
	if err != nil {
		return models.Job{}, false, err
	}
	if claimed.ID == uuid.Nil {
		return models.Job{}, false, nil
	}
	return claimed, true, nil
}

func (p *Processor) processJob(ctx context.Context, job models.Job) error {
	track, err := trackForJobType(job.JobType)
	if err != nil {
		_ = p.markJobFailed(ctx, job, err)
		return err
	}
	handler := p.handlers[track]
	if handler == nil {
		handler = HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{}, fmt.Errorf("artifact handler is not registered for track %s", track)
		})
	}

	payload, err := parsePayload(job)
	if err != nil {
		_ = p.markJobFailed(ctx, job, err)
		return err
	}

	var run models.ArtifactRun
	if err := p.db.WithContext(ctx).First(&run, "id = ?", payload.ArtifactRunID).Error; err != nil {
		return p.markJobFailed(ctx, job, fmt.Errorf("load artifact run: %w", err))
	}

	started := time.Now()
	if err := p.markRunRunning(ctx, run.ID, job.Attempts); err != nil {
		return p.markJobFailed(ctx, job, err)
	}
	run.Attempt = job.Attempts
	run.Status = models.ArtifactRunStatusRunning

	jobCtx := ctx
	var cancel context.CancelFunc
	timeout := p.timeoutForTrack(track)
	if timeout > 0 {
		jobCtx, cancel = context.WithTimeout(ctx, timeout)
	} else {
		jobCtx, cancel = context.WithCancel(ctx)
	}
	defer cancel()

	heartbeatCtx, stopHeartbeat := context.WithCancel(ctx)
	defer stopHeartbeat()
	go p.runHeartbeat(heartbeatCtx, job.ID)

	result, err := handler.Handle(jobCtx, run)
	if jobCtx.Err() != nil {
		err = fmt.Errorf("artifact %s timed out after %s: %w", track, timeout, jobCtx.Err())
	}
	if err != nil {
		status := models.ArtifactRunStatusFailed
		metrics.ArtifactTrackDurationSeconds.WithLabelValues(string(track), string(status)).Observe(time.Since(started).Seconds())
		metrics.ArtifactTrackRunsTotal.WithLabelValues(string(track), string(status)).Inc()
		metrics.ArtifactTrackAttempts.WithLabelValues(string(track), string(status)).Observe(float64(job.Attempts))
		if job.Attempts >= queue.MaxAttempts {
			p.publishTrackFinished(ctx, run, job, models.ArtifactRunStatusFailed)
		}
		return p.retryOrFailRunAndJob(ctx, run, job, err)
	}

	if result.Status == "" {
		result.Status = models.ArtifactRunStatusSucceeded
	}
	if result.Status != models.ArtifactRunStatusSucceeded && result.Status != models.ArtifactRunStatusSkipped {
		return p.retryOrFailRunAndJob(ctx, run, job, fmt.Errorf("handler returned non-terminal success status %q", result.Status))
	}
	if err := p.markRunAndJobCompleted(ctx, run.ID, job.ID, job.Attempts, result); err != nil {
		return err
	}

	metrics.ArtifactTrackDurationSeconds.WithLabelValues(string(track), string(result.Status)).Observe(time.Since(started).Seconds())
	metrics.ArtifactTrackRunsTotal.WithLabelValues(string(track), string(result.Status)).Inc()
	metrics.ArtifactTrackAttempts.WithLabelValues(string(track), string(result.Status)).Observe(float64(job.Attempts))
	run.Status = result.Status
	if result.Status == models.ArtifactRunStatusSucceeded && p.conclusions != nil {
		if _, err := p.conclusions.WriteIfComplete(ctx, run.ProjectID, run.AnalysisVersion); err != nil {
			slog.Error("artifact conclusion memory write failed",
				"artifact_run_id", run.ID,
				"project_id", run.ProjectID,
				"analysis_version", run.AnalysisVersion,
				"error", err)
		}
	}
	p.publishTrackFinished(ctx, run, job, result.Status)
	slog.Info("artifact job completed",
		"job_id", job.ID,
		"artifact_run_id", run.ID,
		"track", track,
		"status", result.Status,
		"attempt", job.Attempts)
	return nil
}

func (p *Processor) runHeartbeat(ctx context.Context, jobID uuid.UUID) {
	ticker := time.NewTicker(p.heartbeatInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			now := time.Now().UTC()
			if err := p.db.WithContext(ctx).Model(&models.Job{}).
				Where("id = ? AND status = ?", jobID, models.JobStatusProcessing).
				Update("locked_at", &now).Error; err != nil {
				slog.Warn("artifact heartbeat failed", "job_id", jobID, "error", err)
			}
		}
	}
}

func (p *Processor) publishTrackFinished(ctx context.Context, run models.ArtifactRun, job models.Job, status models.ArtifactRunStatus) {
	payload := map[string]any{
		"artifact_run_id":  run.ID.String(),
		"job_id":           job.ID.String(),
		"project_id":       run.ProjectID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"status":           string(status),
		"attempt":          job.Attempts,
	}
	events.PublishBestEffort(ctx, p.publisher, slog.Default(), events.Event{
		Type:    events.TypeArtifactTrackFinished,
		Payload: payload,
	})
}

func (p *Processor) markRunRunning(ctx context.Context, runID uuid.UUID, attempt int) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusRunning,
			"attempt":       attempt,
			"error_message": "",
			"started_at":    &now,
			"finished_at":   nil,
		}).Error
}

func (p *Processor) markRunCompleted(ctx context.Context, runID uuid.UUID, attempt int, result HandlerResult) error {
	meta := result.Meta
	if meta == nil {
		meta = map[string]any{}
	}
	metaJSON, err := marshalJSON(meta)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":             result.Status,
			"attempt":            attempt,
			"error_message":      "",
			"finished_at":        &now,
			"space_item_id":      result.SpaceItemID,
			"lexicon_term_count": result.LexiconTermCount,
			"artifact_meta":      metaJSON,
		}).Error
}

func (p *Processor) markRunAndJobCompleted(ctx context.Context, runID uuid.UUID, jobID uuid.UUID, attempt int, result HandlerResult) error {
	meta := result.Meta
	if meta == nil {
		meta = map[string]any{}
	}
	metaJSON, err := marshalJSON(meta)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.ArtifactRun{}).
			Where("id = ?", runID).
			Updates(map[string]any{
				"status":             result.Status,
				"attempt":            attempt,
				"error_message":      "",
				"finished_at":        &now,
				"space_item_id":      result.SpaceItemID,
				"lexicon_term_count": result.LexiconTermCount,
				"artifact_meta":      metaJSON,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&models.Job{}).
			Where("id = ?", jobID).
			Updates(map[string]any{
				"status":       models.JobStatusSuccess,
				"locked_at":    nil,
				"completed_at": &now,
			}).Error
	})
}

func (p *Processor) markRunFailed(ctx context.Context, runID uuid.UUID, attempt int, runErr error) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"attempt":       attempt,
			"error_message": truncateError(runErr),
			"finished_at":   &now,
		}).Error
}

func (p *Processor) retryOrFailRunAndJob(ctx context.Context, run models.ArtifactRun, job models.Job, runErr error) error {
	errorClass := classifyArtifactError(runErr)
	if errorClass == models.JobErrorClassTerminal || job.Attempts >= maxAttemptsForJob(job) {
		if err := p.markRunAndJobFailed(ctx, run.ID, job.ID, job.Attempts, runErr, errorClass); err != nil {
			return err
		}
		return p.failDependentProfiles(ctx, run, runErr)
	}
	return p.markRunAndJobPending(ctx, run.ID, job.ID, job.Attempts, runErr, errorClass, p.nextRetryAt(job, time.Now().UTC()))
}

func (p *Processor) markRunAndJobPending(ctx context.Context, runID uuid.UUID, jobID uuid.UUID, attempt int, runErr error, errorClass models.JobErrorClass, availableAt time.Time) error {
	msg := truncateError(runErr)
	return p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.ArtifactRun{}).
			Where("id = ?", runID).
			Updates(map[string]any{
				"status":        models.ArtifactRunStatusPending,
				"attempt":       attempt,
				"error_message": msg,
				"finished_at":   nil,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&models.Job{}).
			Where("id = ?", jobID).
			Updates(map[string]any{
				"status":        models.JobStatusPending,
				"locked_at":     nil,
				"available_at":  &availableAt,
				"error_message": msg,
				"error_class":   errorClass,
			}).Error
	})
}

func (p *Processor) markRunAndJobFailed(ctx context.Context, runID uuid.UUID, jobID uuid.UUID, attempt int, runErr error, errorClass models.JobErrorClass) error {
	now := time.Now().UTC()
	msg := truncateError(runErr)
	return p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.ArtifactRun{}).
			Where("id = ?", runID).
			Updates(map[string]any{
				"status":        models.ArtifactRunStatusFailed,
				"attempt":       attempt,
				"error_message": msg,
				"finished_at":   &now,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&models.Job{}).
			Where("id = ?", jobID).
			Updates(map[string]any{
				"status":        models.JobStatusFailed,
				"locked_at":     nil,
				"available_at":  nil,
				"completed_at":  &now,
				"error_message": msg,
				"error_class":   errorClass,
			}).Error
	})
}

func (p *Processor) markJobSuccess(ctx context.Context, job models.Job) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":       models.JobStatusSuccess,
			"locked_at":    nil,
			"available_at": nil,
			"completed_at": &now,
		}).Error
}

func (p *Processor) markJobFailed(ctx context.Context, job models.Job, runErr error) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":        models.JobStatusFailed,
			"locked_at":     nil,
			"available_at":  nil,
			"completed_at":  &now,
			"error_message": truncateError(runErr),
			"error_class":   classifyArtifactError(runErr),
		}).Error
}

func (p *Processor) failDependentProfiles(ctx context.Context, dependency models.ArtifactRun, cause error) error {
	if dependency.Track != models.ArtifactTrackEnrich && dependency.Track != models.ArtifactTrackLexicon {
		return nil
	}
	msg := truncateError(fmt.Errorf("required artifact dependency %s failed: %w", dependency.Track, cause))
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var profile models.ArtifactRun
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("project_id = ? AND analysis_version = ? AND track = ?", dependency.ProjectID, dependency.AnalysisVersion, models.ArtifactTrackProfile).
			First(&profile).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		if profile.Status == models.ArtifactRunStatusSucceeded || profile.Status == models.ArtifactRunStatusFailed || profile.Status == models.ArtifactRunStatusSkipped {
			return nil
		}
		if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", profile.ID).Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"error_message": msg,
			"finished_at":   &now,
		}).Error; err != nil {
			return err
		}
		if profile.JobID == nil {
			return nil
		}
		return tx.Model(&models.Job{}).
			Where("id = ? AND status IN ?", *profile.JobID, []models.JobStatus{models.JobStatusPending, models.JobStatusProcessing}).
			Updates(map[string]any{
				"status":        models.JobStatusFailed,
				"locked_at":     nil,
				"available_at":  nil,
				"completed_at":  &now,
				"error_message": msg,
				"error_class":   models.JobErrorClassTerminal,
			}).Error
	})
}

func (p *Processor) RecoverStale(ctx context.Context) (int, error) {
	if err := ensureDB(p.db); err != nil {
		return 0, err
	}
	now := time.Now().UTC()
	staleTime := now.Add(-queue.LockTimeout)
	recovered := 0
	err := p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var staleJobs []models.Job
		if err := tx.
			Where("status = ? AND job_type IN ? AND (locked_at IS NULL OR locked_at < ?)", models.JobStatusProcessing, artifactJobTypes(), staleTime).
			Find(&staleJobs).Error; err != nil {
			return err
		}
		for _, job := range staleJobs {
			payload, err := parsePayload(job)
			if err != nil {
				if updateErr := tx.Model(&models.Job{}).Where("id = ?", job.ID).Updates(map[string]any{
					"status":        models.JobStatusFailed,
					"locked_at":     nil,
					"completed_at":  &now,
					"error_message": truncateError(err),
				}).Error; updateErr != nil {
					return updateErr
				}
				recovered++
				continue
			}
			msg := "artifact job lease expired; worker likely crashed or stopped heartbeating"
			if job.Attempts >= maxAttemptsForJob(job) {
				if err := markRunAndJobFailedTx(tx, payload.ArtifactRunID, job.ID, job.Attempts, msg, now, models.JobErrorClassRetryable); err != nil {
					return err
				}
			} else {
				availableAt := p.nextRetryAt(job, now)
				if err := markRunAndJobPendingTx(tx, payload.ArtifactRunID, job.ID, job.Attempts, msg, availableAt, models.JobErrorClassRetryable); err != nil {
					return err
				}
			}
			recovered++
		}

		var runningRuns []models.ArtifactRun
		if err := tx.Where("status = ?", models.ArtifactRunStatusRunning).Find(&runningRuns).Error; err != nil {
			return err
		}
		for _, run := range runningRuns {
			if run.JobID == nil {
				if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Updates(map[string]any{
					"status":        models.ArtifactRunStatusFailed,
					"error_message": "artifact run has no owning job",
					"finished_at":   &now,
				}).Error; err != nil {
					return err
				}
				recovered++
				continue
			}
			var job models.Job
			if err := tx.First(&job, "id = ?", *run.JobID).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					if updateErr := tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Updates(map[string]any{
						"status":        models.ArtifactRunStatusFailed,
						"error_message": "artifact owning job no longer exists",
						"finished_at":   &now,
					}).Error; updateErr != nil {
						return updateErr
					}
					recovered++
					continue
				}
				return err
			}
			switch job.Status {
			case models.JobStatusProcessing:
				continue
			case models.JobStatusPending:
				if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Updates(map[string]any{
					"status":        models.ArtifactRunStatusPending,
					"attempt":       job.Attempts,
					"error_message": job.ErrorMessage,
					"finished_at":   nil,
				}).Error; err != nil {
					return err
				}
			case models.JobStatusFailed, models.JobStatusTimeout:
				if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Updates(map[string]any{
					"status":        models.ArtifactRunStatusFailed,
					"attempt":       job.Attempts,
					"error_message": job.ErrorMessage,
					"finished_at":   &now,
				}).Error; err != nil {
					return err
				}
			default:
				if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Updates(map[string]any{
					"status":        models.ArtifactRunStatusFailed,
					"attempt":       job.Attempts,
					"error_message": "artifact run/job state diverged after terminal job status",
					"finished_at":   &now,
				}).Error; err != nil {
					return err
				}
			}
			recovered++
		}
		dependencyFailures, err := failProfilesWithFailedDependenciesTx(tx, now)
		if err != nil {
			return err
		}
		recovered += dependencyFailures
		return nil
	})
	return recovered, err
}

func parsePayload(job models.Job) (JobPayload, error) {
	var payload JobPayload
	if strings.TrimSpace(job.Options) == "" {
		return payload, fmt.Errorf("artifact job options are empty")
	}
	if err := json.Unmarshal([]byte(job.Options), &payload); err != nil {
		return payload, fmt.Errorf("parse artifact job payload: %w", err)
	}
	if payload.ArtifactRunID == uuid.Nil {
		return payload, fmt.Errorf("artifact_run_id is required")
	}
	return payload, nil
}

func profileDependencyReadySQL() string {
	return `jobs.job_type <> ? OR (
		EXISTS (
			SELECT 1 FROM artifact_runs dep
			WHERE dep.project_id = ar.project_id
			  AND dep.analysis_version = ar.analysis_version
			  AND dep.track = ?
			  AND dep.status = ?
		)
		AND EXISTS (
			SELECT 1 FROM artifact_runs dep
			WHERE dep.project_id = ar.project_id
			  AND dep.analysis_version = ar.analysis_version
			  AND dep.track = ?
			  AND dep.status = ?
		)
	)`
}

func (p *Processor) timeoutForTrack(track models.ArtifactTrack) time.Duration {
	if p.trackTimeouts != nil {
		if timeout := p.trackTimeouts[track]; timeout > 0 {
			return timeout
		}
	}
	return defaultTrackTimeouts[track]
}

func copyTrackTimeouts(in map[models.ArtifactTrack]time.Duration) map[models.ArtifactTrack]time.Duration {
	out := make(map[models.ArtifactTrack]time.Duration, len(in))
	for track, timeout := range in {
		out[track] = timeout
	}
	return out
}

func markRunAndJobPendingTx(tx *gorm.DB, runID uuid.UUID, jobID uuid.UUID, attempt int, msg string, availableAt time.Time, errorClass models.JobErrorClass) error {
	if err := tx.Model(&models.ArtifactRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusPending,
			"attempt":       attempt,
			"error_message": msg,
			"finished_at":   nil,
		}).Error; err != nil {
		return err
	}
	return tx.Model(&models.Job{}).
		Where("id = ?", jobID).
		Updates(map[string]any{
			"status":        models.JobStatusPending,
			"locked_at":     nil,
			"available_at":  &availableAt,
			"error_message": msg,
			"error_class":   errorClass,
		}).Error
}

func markRunAndJobFailedTx(tx *gorm.DB, runID uuid.UUID, jobID uuid.UUID, attempt int, msg string, now time.Time, errorClass models.JobErrorClass) error {
	if err := tx.Model(&models.ArtifactRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"attempt":       attempt,
			"error_message": msg,
			"finished_at":   &now,
		}).Error; err != nil {
		return err
	}
	return tx.Model(&models.Job{}).
		Where("id = ?", jobID).
		Updates(map[string]any{
			"status":        models.JobStatusFailed,
			"locked_at":     nil,
			"available_at":  nil,
			"completed_at":  &now,
			"error_message": msg,
			"error_class":   errorClass,
		}).Error
}

func failProfilesWithFailedDependenciesTx(tx *gorm.DB, now time.Time) (int, error) {
	var profiles []models.ArtifactRun
	if err := tx.Model(&models.ArtifactRun{}).
		Where("track = ? AND status IN ?", models.ArtifactTrackProfile, []models.ArtifactRunStatus{
			models.ArtifactRunStatusPending,
			models.ArtifactRunStatusRunning,
		}).
		Where(`EXISTS (
			SELECT 1 FROM artifact_runs dep
			WHERE dep.project_id = artifact_runs.project_id
			  AND dep.analysis_version = artifact_runs.analysis_version
			  AND dep.track IN ?
			  AND dep.status = ?
		)`, []models.ArtifactTrack{models.ArtifactTrackEnrich, models.ArtifactTrackLexicon}, models.ArtifactRunStatusFailed).
		Find(&profiles).Error; err != nil {
		return 0, err
	}

	failed := 0
	for _, profile := range profiles {
		var dependency models.ArtifactRun
		if err := tx.Model(&models.ArtifactRun{}).
			Where("project_id = ? AND analysis_version = ? AND track IN ? AND status = ?",
				profile.ProjectID,
				profile.AnalysisVersion,
				[]models.ArtifactTrack{models.ArtifactTrackEnrich, models.ArtifactTrackLexicon},
				models.ArtifactRunStatusFailed,
			).
			Order("updated_at ASC").
			First(&dependency).Error; err != nil {
			return failed, err
		}
		cause := strings.TrimSpace(dependency.ErrorMessage)
		if cause == "" {
			cause = "dependency run failed"
		}
		msg := truncateError(fmt.Errorf("required artifact dependency %s failed: %s", dependency.Track, cause))
		if err := tx.Model(&models.ArtifactRun{}).Where("id = ?", profile.ID).Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"error_message": msg,
			"finished_at":   &now,
		}).Error; err != nil {
			return failed, err
		}
		if profile.JobID != nil {
			if err := tx.Model(&models.Job{}).
				Where("id = ? AND status IN ?", *profile.JobID, []models.JobStatus{models.JobStatusPending, models.JobStatusProcessing}).
				Updates(map[string]any{
					"status":        models.JobStatusFailed,
					"locked_at":     nil,
					"available_at":  nil,
					"completed_at":  &now,
					"error_message": msg,
					"error_class":   models.JobErrorClassTerminal,
				}).Error; err != nil {
				return failed, err
			}
		}
		failed++
	}
	return failed, nil
}

func maxAttemptsForJob(job models.Job) int {
	if job.MaxAttempts > 0 {
		return job.MaxAttempts
	}
	return queue.MaxAttempts
}

func (p *Processor) nextRetryAt(job models.Job, now time.Time) time.Time {
	base := p.retryBaseDelay
	if base <= 0 {
		base = defaultRetryBaseDelay
	}
	maxDelay := p.retryMaxDelay
	if maxDelay <= 0 {
		maxDelay = defaultRetryMaxDelay
	}
	attempt := job.Attempts
	if attempt < 1 {
		attempt = 1
	}
	delay := base
	for i := 1; i < attempt; i++ {
		delay *= 2
		if delay >= maxDelay {
			delay = maxDelay
			break
		}
	}
	if delay > maxDelay {
		delay = maxDelay
	}
	jitter := time.Duration(job.ID.ID()%1000) * time.Millisecond
	return now.Add(delay + jitter)
}

func classifyArtifactError(err error) models.JobErrorClass {
	if err == nil {
		return models.JobErrorClassUnknown
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return models.JobErrorClassRetryable
	}
	msg := strings.ToLower(err.Error())
	terminalNeedles := []string{
		"artifact job options are empty",
		"artifact_run_id is required",
		"parse artifact job payload",
		"artifact handler is not registered",
		"unsupported artifact",
		"invalid artifact",
		"handler returned non-terminal success status",
	}
	for _, needle := range terminalNeedles {
		if strings.Contains(msg, needle) {
			return models.JobErrorClassTerminal
		}
	}
	return models.JobErrorClassRetryable
}

func defaultWorkerID() string {
	host, err := os.Hostname()
	if err != nil || strings.TrimSpace(host) == "" {
		host = "unknown-host"
	}
	return fmt.Sprintf("%s:%d", host, os.Getpid())
}

func artifactJobTypes() []models.JobType {
	return []models.JobType{
		models.JobTypeArtifactEnrich,
		models.JobTypeArtifactLexicon,
		models.JobTypeArtifactProfile,
		models.JobTypeArtifactDiagram,
	}
}
