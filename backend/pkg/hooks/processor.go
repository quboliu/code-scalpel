package hooks

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/scripts"
)

const defaultProcessorPollInterval = 2 * time.Second

type Processor struct {
	db           *gorm.DB
	scripts      *scripts.Service
	executor     *scripts.Executor
	pollInterval time.Duration
	logger       *slog.Logger
}

func NewProcessor(db *gorm.DB, scriptService *scripts.Service, executor *scripts.Executor) *Processor {
	return &Processor{
		db: db, scripts: scriptService, executor: executor,
		pollInterval: defaultProcessorPollInterval,
		logger:       slog.Default(),
	}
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
			p.logger.Error("failed to claim hook job", "error", err)
			return
		}
		if !ok {
			return
		}
		if err := p.processJob(ctx, job); err != nil {
			p.logger.Error("hook job processor error", "job_id", job.ID, "error", err)
		}
	}
}

func (p *Processor) claimNextJob(ctx context.Context) (models.Job, bool, error) {
	var claimed models.Job
	err := p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var job models.Job
		err := tx.Where("status = ? AND job_type = ? AND attempts < ?", models.JobStatusPending, models.JobTypeHookExecute, queue.MaxAttempts).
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
		if err := tx.Model(&models.Job{}).Where("id = ? AND status = ?", job.ID, models.JobStatusPending).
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
	payload, err := ParseExecutePayload(job.Options)
	if err != nil {
		_ = p.markJobFailed(ctx, job, err)
		return err
	}
	var hook models.Hook
	if err := p.db.WithContext(ctx).First(&hook, "id = ? AND owner_id = ? AND enabled = ?", payload.HookID, payload.OwnerID, true).Error; err != nil {
		_ = p.markJobFailed(ctx, job, err)
		return err
	}
	if hook.Target != payload.Target || hook.TargetID != payload.TargetID {
		err := fmt.Errorf("hook target changed since dispatch")
		_ = p.markJobFailed(ctx, job, err)
		return err
	}

	switch payload.Target {
	case models.HookTargetScript:
		_, recipe, err := p.scripts.LoadEnabled(ctx, payload.OwnerID, payload.TargetID)
		if err != nil {
			_ = p.markJobFailed(ctx, job, err)
			return err
		}
		err = p.executor.Execute(ctx, scripts.ExecutionContext{
			OwnerID: payload.OwnerID, EventID: payload.EventID, Payload: payload.EventPayload,
		}, recipe)
		if err != nil {
			return p.retryOrFailJob(ctx, job, err)
		}
	case models.HookTargetSkill:
		err := p.executor.Execute(ctx, scripts.ExecutionContext{
			OwnerID: payload.OwnerID, EventID: payload.EventID, Payload: payload.EventPayload,
		}, scripts.Recipe{Steps: []scripts.Step{{
			Action: scripts.ActionNotify,
			Params: []byte(`{"summary":"hook skill target queued for manual review"}`),
		}}})
		if err != nil {
			return p.retryOrFailJob(ctx, job, err)
		}
	default:
		err := fmt.Errorf("unsupported hook target %q", payload.Target)
		_ = p.markJobFailed(ctx, job, err)
		return err
	}
	return p.markJobSuccess(ctx, job)
}

func (p *Processor) retryOrFailJob(ctx context.Context, job models.Job, runErr error) error {
	if job.Attempts >= queue.MaxAttempts {
		return p.markJobFailed(ctx, job, runErr)
	}
	return p.db.WithContext(ctx).Model(&models.Job{}).Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":        models.JobStatusPending,
			"locked_at":     nil,
			"error_message": truncateError(runErr),
		}).Error
}

func (p *Processor) markJobSuccess(ctx context.Context, job models.Job) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.Job{}).Where("id = ?", job.ID).
		Updates(map[string]any{"status": models.JobStatusSuccess, "locked_at": nil, "completed_at": &now}).Error
}

func (p *Processor) markJobFailed(ctx context.Context, job models.Job, runErr error) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).Model(&models.Job{}).Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":        models.JobStatusFailed,
			"locked_at":     nil,
			"completed_at":  &now,
			"error_message": truncateError(runErr),
		}).Error
}

func truncateError(err error) string {
	if err == nil {
		return ""
	}
	msg := err.Error()
	if len(msg) > 2000 {
		return msg[:2000]
	}
	return msg
}
