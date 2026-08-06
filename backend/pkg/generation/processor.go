package generation

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const defaultPollInterval = 2 * time.Second

// Processor claims pending runs and executes them in the API process.
type Processor struct {
	db           *gorm.DB
	orchestrator *Orchestrator
	pollInterval time.Duration
}

// NewProcessor creates a generation processor.
func NewProcessor(db *gorm.DB, cfg config.GenerationConfig, s3 *s3client.Client) *Processor {
	return &Processor{
		db:           db,
		orchestrator: NewOrchestrator(db, cfg, s3),
		pollInterval: defaultPollInterval,
	}
}

// NewProcessorWithRuntime creates a generation processor backed by live runtime config.
func NewProcessorWithRuntime(db *gorm.DB, cfg config.GenerationConfig, llm CompletionProvider, resolver RuntimeGenerationResolver, s3 *s3client.Client) *Processor {
	return &Processor{
		db:           db,
		orchestrator: NewOrchestratorWithRuntime(db, cfg, llm, resolver, s3),
		pollInterval: defaultPollInterval,
	}
}

// Start launches the background generation loop.
func (p *Processor) Start(ctx context.Context) {
	go p.run(ctx)
}

// Run executes the generation loop until the context is canceled.
func (p *Processor) Run(ctx context.Context) {
	p.run(ctx)
}

func (p *Processor) run(ctx context.Context) {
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
	p.syncQueueDepth(ctx)

	for {
		runID, ok, err := p.claimNextRun(ctx)
		if err != nil {
			slog.Error("failed to claim generation run", "error", err)
			return
		}
		if !ok {
			p.syncQueueDepth(ctx)
			return
		}

		p.syncQueueDepth(ctx)
		provider := p.resolveMetricProvider(ctx, runID)
		startedAt := time.Now()
		metrics.GenerationRunsInProgress.Inc()

		if err := p.orchestrator.ExecuteRun(ctx, runID); err != nil {
			if errors.Is(err, ErrRunCancelled) {
				metrics.GenerationRunDuration.WithLabelValues(provider).Observe(time.Since(startedAt).Seconds())
				metrics.GenerationRunsProcessedTotal.WithLabelValues(statusCancelled, provider).Inc()
				metrics.GenerationRunsInProgress.Dec()
				slog.Info("generation run canceled", "run_id", runID)
				p.syncQueueDepth(ctx)
				continue
			}
			metrics.GenerationRunDuration.WithLabelValues(provider).Observe(time.Since(startedAt).Seconds())
			metrics.GenerationRunsProcessedTotal.WithLabelValues(statusFailed, provider).Inc()
			metrics.GenerationRunsInProgress.Dec()
			slog.Error("generation run execution failed", "run_id", runID, "error", err)
			if markErr := p.markFailed(ctx, runID, err); markErr != nil {
				slog.Error("failed to mark generation run as failed", "run_id", runID, "error", markErr)
			}
			p.syncQueueDepth(ctx)
			continue
		}

		metrics.GenerationRunDuration.WithLabelValues(provider).Observe(time.Since(startedAt).Seconds())
		metrics.GenerationRunsProcessedTotal.WithLabelValues(statusSuccess, provider).Inc()
		metrics.GenerationRunsInProgress.Dec()
		slog.Info("generation run completed", "run_id", runID)
		p.syncQueueDepth(ctx)
	}
}

func (p *Processor) claimNextRun(ctx context.Context) (uuid.UUID, bool, error) {
	var claimedRunID uuid.UUID

	err := p.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var run models.GenerationRun
		err := tx.
			Where("status = ?", "pending").
			Order("created_at ASC").
			Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
			First(&run).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}

		now := time.Now().UTC()
		if err := tx.Model(&models.GenerationRun{}).
			Where("id = ? AND status = ?", run.ID, "pending").
			Updates(map[string]any{
				"status":        "running",
				"started_at":    &now,
				"completed_at":  nil,
				"error_message": "",
			}).Error; err != nil {
			return err
		}

		claimedRunID = run.ID
		return nil
	})
	if err != nil {
		return uuid.Nil, false, err
	}
	if claimedRunID == uuid.Nil {
		return uuid.Nil, false, nil
	}
	return claimedRunID, true, nil
}

func (p *Processor) markFailed(ctx context.Context, runID uuid.UUID, runErr error) error {
	now := time.Now().UTC()
	return p.db.WithContext(ctx).
		Model(&models.GenerationRun{}).
		Where("id = ?", runID).
		Updates(map[string]any{
			"status":        statusFailed,
			"completed_at":  &now,
			"error_message": truncateString(strings.TrimSpace(runErr.Error()), 1000),
		}).Error
}

func (p *Processor) syncQueueDepth(ctx context.Context) {
	var pending int64
	if err := p.db.WithContext(ctx).
		Model(&models.GenerationRun{}).
		Where("status = ?", "pending").
		Count(&pending).Error; err != nil {
		slog.Warn("failed to refresh generation queue depth metric", "error", err)
		return
	}

	metrics.GenerationRunQueueDepth.Set(float64(pending))
}

func (p *Processor) resolveMetricProvider(ctx context.Context, runID uuid.UUID) string {
	var run models.GenerationRun
	if err := p.db.WithContext(ctx).
		Select("model_provider", "model_name").
		First(&run, "id = ?", runID).Error; err != nil {
		return "unknown"
	}

	if strings.EqualFold(strings.TrimSpace(run.ModelProvider), "rule-based") {
		return "rule-based"
	}
	if p.orchestrator.resolver != nil {
		selection, err := p.orchestrator.resolver.ResolveGeneration(ctx, run.ModelProvider, run.ModelName)
		if err == nil && strings.TrimSpace(selection.Provider) != "" {
			return strings.TrimSpace(selection.Provider)
		}
	}
	provider := strings.TrimSpace(p.orchestrator.cfg.ResolveProvider(run.ModelProvider))
	if provider == "" {
		return "unknown"
	}
	return provider
}
