package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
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

type Processor struct {
	db           *gorm.DB
	handlers     map[models.ArtifactTrack]Handler
	pollInterval time.Duration
	publisher    events.Publisher
	conclusions  *ConclusionMemoryWriter
}

func NewProcessor(db *gorm.DB, handlers map[models.ArtifactTrack]Handler) *Processor {
	return &Processor{
		db:           db,
		handlers:     handlers,
		pollInterval: defaultPollInterval,
	}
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
	go p.Run(ctx)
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
		err := tx.Where("status = ? AND job_type IN ? AND attempts < ?", models.JobStatusPending, artifactJobTypes(), queue.MaxAttempts).
			Order("priority ASC, created_at ASC").
			Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
			First(&job).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}

		now := time.Now().UTC()
		if err := tx.Model(&models.Job{}).
			Where("id = ? AND status = ?", job.ID, models.JobStatusPending).
			Updates(map[string]any{
				"status":     models.JobStatusProcessing,
				"locked_at":  &now,
				"started_at": &now,
				"attempts":   gorm.Expr("attempts + 1"),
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

	result, err := handler.Handle(ctx, run)
	if err != nil {
		status := models.ArtifactRunStatusFailed
		metrics.ArtifactTrackDurationSeconds.WithLabelValues(string(track), string(status)).Observe(time.Since(started).Seconds())
		metrics.ArtifactTrackRunsTotal.WithLabelValues(string(track), string(status)).Inc()
		metrics.ArtifactTrackAttempts.WithLabelValues(string(track), string(status)).Observe(float64(job.Attempts))
		if updateErr := p.markRunFailed(ctx, run.ID, job.Attempts, err); updateErr != nil {
			err = errors.Join(err, updateErr)
		}
		if job.Attempts >= queue.MaxAttempts {
			p.publishTrackFinished(ctx, run, job, models.ArtifactRunStatusFailed)
		}
		return p.retryOrFailJob(ctx, job, err)
	}

	if result.Status == "" {
		result.Status = models.ArtifactRunStatusSucceeded
	}
	if result.Status != models.ArtifactRunStatusSucceeded && result.Status != models.ArtifactRunStatusSkipped {
		return p.retryOrFailJob(ctx, job, fmt.Errorf("handler returned non-terminal success status %q", result.Status))
	}
	if err := p.markRunCompleted(ctx, run.ID, job.Attempts, result); err != nil {
		return p.retryOrFailJob(ctx, job, err)
	}
	if err := p.markJobSuccess(ctx, job); err != nil {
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

func (p *Processor) retryOrFailJob(ctx context.Context, job models.Job, runErr error) error {
	if job.Attempts >= queue.MaxAttempts {
		return p.markJobFailed(ctx, job, runErr)
	}
	return p.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":        models.JobStatusPending,
			"locked_at":     nil,
			"error_message": truncateError(runErr),
		}).Error
}

func (p *Processor) markJobSuccess(ctx context.Context, job models.Job) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.Job{}).
		Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":       models.JobStatusSuccess,
			"locked_at":    nil,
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
			"completed_at":  &now,
			"error_message": truncateError(runErr),
		}).Error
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

func artifactJobTypes() []models.JobType {
	return []models.JobType{
		models.JobTypeArtifactEnrich,
		models.JobTypeArtifactLexicon,
		models.JobTypeArtifactProfile,
		models.JobTypeArtifactDiagram,
	}
}
