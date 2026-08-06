package diagramsets

import (
	"context"
	"log/slog"
	"time"
)

// Default cadence — chosen to balance "fresh enough for interactive use" with
// "doesn't constantly poll an empty queue." Overridable via RunnerConfig.
const (
	defaultPollInterval    = 8 * time.Second
	defaultRecoverInterval = 60 * time.Second
	defaultBatchSize       = 4
)

// RunnerConfig controls the background indexer loop.
type RunnerConfig struct {
	Queue           *Queue
	Indexer         *Indexer
	Logger          *slog.Logger
	PollInterval    time.Duration
	RecoverInterval time.Duration
	BatchSize       int
}

// Runner consumes the diagram_index_jobs queue in the background. Cancel the
// context passed to Run to stop it; in-flight jobs will be marked failed when
// the next iteration sees the cancellation.
type Runner struct {
	cfg RunnerConfig
}

// NewRunner constructs a runner with sensible defaults for any unset config field.
func NewRunner(cfg RunnerConfig) *Runner {
	if cfg.PollInterval <= 0 {
		cfg.PollInterval = defaultPollInterval
	}
	if cfg.RecoverInterval <= 0 {
		cfg.RecoverInterval = defaultRecoverInterval
	}
	if cfg.BatchSize <= 0 {
		cfg.BatchSize = defaultBatchSize
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.Default()
	}
	return &Runner{cfg: cfg}
}

// Run blocks until ctx is canceled. Two tickers run in parallel: the work
// poll claims pending jobs in batches; the recovery poll re-pends rows whose
// processing lock is stale (e.g. after a hard restart mid-job).
func (r *Runner) Run(ctx context.Context) {
	logger := r.cfg.Logger.With("subsystem", "diagramsets.runner")
	logger.Info("starting", "poll", r.cfg.PollInterval, "recover", r.cfg.RecoverInterval, "batch", r.cfg.BatchSize)
	defer logger.Info("stopped")

	workTick := time.NewTicker(r.cfg.PollInterval)
	defer workTick.Stop()
	recoverTick := time.NewTicker(r.cfg.RecoverInterval)
	defer recoverTick.Stop()

	// Drain once on start so a deploy that re-pends rows doesn't wait a full
	// tick before doing useful work.
	r.drainOnce(ctx, logger)

	for {
		select {
		case <-ctx.Done():
			return
		case <-workTick.C:
			r.drainOnce(ctx, logger)
		case <-recoverTick.C:
			n, err := r.cfg.Queue.RecoverStale()
			if err != nil {
				logger.Warn("recover stale failed", "error", err)
				continue
			}
			if n > 0 {
				logger.Info("recovered stale jobs", "count", n)
			}
		}
	}
}

func (r *Runner) drainOnce(ctx context.Context, logger *slog.Logger) {
	jobs, err := r.cfg.Queue.Dequeue(r.cfg.BatchSize)
	if err != nil {
		logger.Warn("dequeue failed", "error", err)
		return
	}
	for i := range jobs {
		j := jobs[i]
		if ctx.Err() != nil {
			// Process started but context canceled — mark failed so the row
			// is visible as "not in flight" rather than dangling at processing.
			_ = r.cfg.Queue.MarkFailed(j.ID, ctx.Err())
			continue
		}
		if err := r.cfg.Indexer.Index(ctx, j.DiagramID); err != nil {
			logger.Warn("index failed", "diagram_id", j.DiagramID, "job_id", j.ID, "error", err)
			if mErr := r.cfg.Queue.MarkFailed(j.ID, err); mErr != nil {
				logger.Warn("mark failed failed", "job_id", j.ID, "error", mErr)
			}
			continue
		}
		if err := r.cfg.Queue.MarkDone(j.ID); err != nil {
			logger.Warn("mark done failed", "job_id", j.ID, "error", err)
		}
	}
}
