package paradigmextraction

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/codesetreverse"
)

const (
	defaultPollInterval      = 8 * time.Second
	defaultBackfillInterval  = 5 * time.Minute
	defaultRecoverInterval   = time.Minute
	defaultHeartbeatInterval = 30 * time.Second
	defaultStaleAfter        = 5 * time.Minute
	defaultBatchSize         = 4
	defaultBackfillBatchSize = 100
)

type DispatcherConfig struct {
	Queue             *Queue
	Extractor         *Extractor
	Logger            *slog.Logger
	PollInterval      time.Duration
	BackfillInterval  time.Duration
	RecoverInterval   time.Duration
	HeartbeatInterval time.Duration
	StaleAfter        time.Duration
	BatchSize         int
	BackfillBatchSize int
	// BackfillDisabled 关闭存量资产守护 backfill（创建点入队不受影响）。
	// dev 栈控 LLM 成本用：2026-07-15 用户裁决验证抽样即可，不全量跑存量语料。
	BackfillDisabled bool
	// CodesetBackfillEnabled is opt-in because a codeset costs eight reverse
	// documents plus one paradigm extraction. Its false default implements
	// CS_PARADIGM_CODESET_BACKFILL_DISABLED=true by default.
	CodesetBackfillEnabled bool
}

// Dispatcher independently drains paradigm extraction work, revives crashed
// processing leases, and guards the eventual "asset has a system paradigm"
// invariant through periodic backfill.
type Dispatcher struct {
	cfg DispatcherConfig
}

func NewDispatcher(cfg DispatcherConfig) *Dispatcher {
	if cfg.Logger == nil {
		cfg.Logger = slog.Default()
	}
	if cfg.PollInterval <= 0 {
		cfg.PollInterval = defaultPollInterval
	}
	if cfg.BackfillInterval <= 0 {
		cfg.BackfillInterval = defaultBackfillInterval
	}
	if cfg.RecoverInterval <= 0 {
		cfg.RecoverInterval = defaultRecoverInterval
	}
	if cfg.HeartbeatInterval <= 0 {
		cfg.HeartbeatInterval = defaultHeartbeatInterval
	}
	if cfg.StaleAfter <= 0 {
		cfg.StaleAfter = defaultStaleAfter
	}
	if cfg.BatchSize <= 0 {
		cfg.BatchSize = defaultBatchSize
	}
	if cfg.BackfillBatchSize <= 0 {
		cfg.BackfillBatchSize = defaultBackfillBatchSize
	}
	return &Dispatcher{cfg: cfg}
}

// WithCodesetReverse attaches the S3a branch before Run starts. Keeping this
// on the dispatcher makes API wiring possible even though Space is assembled
// after the doc studio services.
func (d *Dispatcher) WithCodesetReverse(reverse *codesetreverse.Reverse) *Dispatcher {
	if d != nil && d.cfg.Extractor != nil {
		d.cfg.Extractor.WithCodesetReverse(reverse)
	}
	return d
}

func (d *Dispatcher) Run(ctx context.Context) {
	logger := d.cfg.Logger.With("subsystem", "paradigm-extraction.dispatcher")
	if d.cfg.Queue == nil || d.cfg.Extractor == nil {
		logger.Error("not started: queue or extractor missing")
		return
	}
	logger.Info("starting",
		"poll", d.cfg.PollInterval,
		"backfill", d.cfg.BackfillInterval,
		"backfill_disabled", d.cfg.BackfillDisabled,
		"codeset_backfill_enabled", d.cfg.CodesetBackfillEnabled,
		"recover", d.cfg.RecoverInterval,
		"batch", d.cfg.BatchSize,
	)
	defer logger.Info("stopped")

	// Recover first so a deploy does not leave an old processing lease blocking
	// the active partial unique index. Backfill then restores missing work before
	// the first immediate drain.
	d.recoverOnce(ctx, logger)
	d.backfillOnce(ctx, logger)
	d.drainOnce(ctx, logger)

	pollTicker := time.NewTicker(d.cfg.PollInterval)
	defer pollTicker.Stop()
	backfillTicker := time.NewTicker(d.cfg.BackfillInterval)
	defer backfillTicker.Stop()
	recoverTicker := time.NewTicker(d.cfg.RecoverInterval)
	defer recoverTicker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-pollTicker.C:
			d.drainOnce(ctx, logger)
		case <-backfillTicker.C:
			d.backfillOnce(ctx, logger)
		case <-recoverTicker.C:
			d.recoverOnce(ctx, logger)
		}
	}
}

func (d *Dispatcher) drainOnce(ctx context.Context, logger *slog.Logger) {
	// Claim only the job that is about to run. Claiming a whole batch and then
	// processing it serially would leave the tail in processing without a
	// heartbeat; a slow LLM call could let another replica recover and claim it.
	for processed := 0; processed < d.cfg.BatchSize; processed++ {
		if ctx.Err() != nil {
			return
		}
		jobs, err := d.cfg.Queue.Dequeue(ctx, 1)
		if err != nil {
			logger.Warn("dequeue failed", "error", err)
			return
		}
		if len(jobs) == 0 {
			return
		}
		d.processOne(ctx, jobs[0], logger)
	}
}

func (d *Dispatcher) processOne(ctx context.Context, job models.ParadigmExtractionJob, logger *slog.Logger) {
	heartbeatDone := make(chan struct{})
	var heartbeatWG sync.WaitGroup
	heartbeatWG.Add(1)
	go func() {
		defer heartbeatWG.Done()
		ticker := time.NewTicker(d.cfg.HeartbeatInterval)
		defer ticker.Stop()
		for {
			select {
			case <-heartbeatDone:
				return
			case <-ctx.Done():
				return
			case <-ticker.C:
				if err := d.cfg.Queue.Heartbeat(ctx, job.ID); err != nil {
					logger.Warn("heartbeat failed", "job_id", job.ID, "error", err)
				}
			}
		}
	}()

	err := d.cfg.Extractor.Extract(ctx, job)
	close(heartbeatDone)
	heartbeatWG.Wait()

	// Request cancellation must not prevent the terminal write; otherwise a
	// graceful shutdown would leave processing rows until stale recovery.
	terminalCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	switch {
	case err == nil:
		if markErr := d.cfg.Queue.MarkSuccess(terminalCtx, job.ID); markErr != nil {
			logger.Warn("mark success failed", "job_id", job.ID, "error", markErr)
		}
	case errors.Is(err, ErrSkippedUserEdited):
		if markErr := d.cfg.Queue.MarkSkippedUserEdited(terminalCtx, job.ID); markErr != nil {
			logger.Warn("mark skipped failed", "job_id", job.ID, "error", markErr)
		}
	default:
		classified := publicJobError(err)
		logger.Warn("extraction failed",
			"job_id", job.ID,
			"asset_kind", job.AssetKind,
			"asset_id", job.AssetID,
			"attempts", job.Attempts,
			"exhausted", job.Attempts >= MaxAttempts,
			"error", classified,
		)
		if markErr := d.cfg.Queue.MarkFailed(terminalCtx, job.ID, classified); markErr != nil {
			logger.Warn("mark failed failed", "job_id", job.ID, "error", markErr)
		}
	}
}

func (d *Dispatcher) backfillOnce(ctx context.Context, logger *slog.Logger) {
	if !d.cfg.BackfillDisabled {
		count, err := d.cfg.Queue.EnqueueMissingSystemParadigms(ctx, d.cfg.BackfillBatchSize)
		if err != nil {
			logger.Warn("backfill failed", "error", err)
		} else if count > 0 {
			logger.Info("backfill enqueued assets", "count", count)
		}
	}
	if d.cfg.CodesetBackfillEnabled {
		count, err := d.cfg.Queue.EnqueueMissingSystemCodesetParadigms(ctx, d.cfg.BackfillBatchSize)
		if err != nil {
			logger.Warn("codeset backfill failed", "error", err)
		} else if count > 0 {
			logger.Info("codeset backfill enqueued assets", "count", count)
		}
	}
}

func (d *Dispatcher) recoverOnce(ctx context.Context, logger *slog.Logger) {
	count, err := d.cfg.Queue.RecoverStale(ctx, d.cfg.StaleAfter)
	if err != nil {
		logger.Warn("recover stale failed", "error", err)
		return
	}
	if count > 0 {
		logger.Info("recovered stale jobs", "count", count)
	}
}

func publicJobError(err error) error {
	switch {
	case errors.Is(err, ErrLLMUnavailable), errors.Is(err, codesetreverse.ErrLLMUnavailable):
		return errors.New("LLM provider is not configured; extraction will retry")
	case errors.Is(err, codesetreverse.ErrInsufficientEvidence):
		return errors.New("too few reverse-design sections contain source evidence")
	case errors.Is(err, codesetreverse.ErrLLMFailed):
		return errors.New("the model could not complete reverse-design synthesis")
	case errors.Is(err, ErrInvalidLLMOutput), errors.Is(err, codesetreverse.ErrInvalidLLMOutput):
		return errors.New("LLM output did not satisfy the extraction contract; extraction will retry")
	case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
		return errors.New("extraction was interrupted; extraction will retry")
	default:
		return errors.New("paradigm extraction failed; extraction will retry")
	}
}
