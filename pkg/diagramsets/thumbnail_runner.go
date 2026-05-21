package diagramsets

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// Thumbnail reconciler (task 202605210841).
//
// ThumbnailRunner is a steady-state reconciliation loop: it scans diagram_sets
// for rows in `pending` thumbnail status, renders each to SVG, uploads it to
// MinIO and flips the row to `ready`. The `thumbnail_status` column is itself
// the work queue — no separate job table.
//
// This decouples thumbnail rendering from diagramsets.Indexer (which does
// tags + embeddings): a slow / hung mermaid render can never block the index
// pipeline, and a render failure never costs an embedding retry.

const (
	thumbnailPollInterval = 10 * time.Second
	thumbnailBatchSize    = 4
	// thumbnailObjectPrefix namespaces thumbnails inside the shared bucket.
	thumbnailObjectPrefix = "diagram-thumbnails/"
	// thumbnailMaxTransientRetries bounds how many times a row may fail
	// transiently (backend unreachable / 5xx / upload error) before it is
	// given up as `failed`. Without this cap a permanently-bad source that a
	// render backend answers with 5xx — d2-renderer wraps even compile errors
	// as HTTP 500 — would be retried forever. The counter is in-memory, so a
	// process restart grants a fresh round of attempts.
	thumbnailMaxTransientRetries = 5
)

// ThumbnailRunnerConfig wires the reconciler. Renderer and Store are required;
// when either is nil Run logs and returns immediately (feature disabled).
type ThumbnailRunnerConfig struct {
	DB        *gorm.DB
	Renderer  *ThumbnailRenderer
	Store     *s3client.Client
	Logger    *slog.Logger
	Interval  time.Duration
	BatchSize int
}

// ThumbnailRunner consumes the `pending` backlog in the background.
type ThumbnailRunner struct {
	cfg ThumbnailRunnerConfig
	// transientHits counts consecutive transient failures per row. Accessed
	// only from the single Run goroutine, so it needs no synchronization.
	transientHits map[uuid.UUID]int
}

// NewThumbnailRunner applies sensible defaults to any unset config field.
func NewThumbnailRunner(cfg ThumbnailRunnerConfig) *ThumbnailRunner {
	if cfg.Interval <= 0 {
		cfg.Interval = thumbnailPollInterval
	}
	if cfg.BatchSize <= 0 {
		cfg.BatchSize = thumbnailBatchSize
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.Default()
	}
	return &ThumbnailRunner{cfg: cfg, transientHits: map[uuid.UUID]int{}}
}

// Run reconciles `pending` rows until ctx is cancelled. It drains a backlog
// fast (loop again immediately after a full batch) then idles at Interval
// once caught up — so the existing 143-row store backfills in a few minutes
// and steady-state polling is cheap.
func (r *ThumbnailRunner) Run(ctx context.Context) {
	logger := r.cfg.Logger.With("subsystem", "diagramsets.thumbnail")
	if r.cfg.DB == nil || r.cfg.Renderer == nil || r.cfg.Store == nil {
		logger.Warn("thumbnail runner disabled: db, renderer or store not configured")
		return
	}
	logger.Info("starting", "interval", r.cfg.Interval, "batch", r.cfg.BatchSize)
	defer logger.Info("stopped")

	for {
		n := r.drainOnce(ctx, logger)
		if ctx.Err() != nil {
			return
		}
		if n >= r.cfg.BatchSize {
			// A full batch likely means more backlog remains — keep draining
			// without the idle wait.
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(r.cfg.Interval):
		}
	}
}

// drainOnce processes up to BatchSize pending rows and returns how many were
// fetched.
func (r *ThumbnailRunner) drainOnce(ctx context.Context, logger *slog.Logger) int {
	var rows []models.DiagramSet
	err := r.cfg.DB.
		Where("thumbnail_status = ?", models.ThumbnailPending).
		Order("updated_at DESC").
		Limit(r.cfg.BatchSize).
		Find(&rows).Error
	if err != nil {
		logger.Warn("fetch pending failed", "error", err)
		return 0
	}
	for i := range rows {
		if ctx.Err() != nil {
			return i
		}
		r.reconcileOne(ctx, logger, &rows[i])
	}
	return len(rows)
}

// reconcileOne renders, uploads and flips the status for one diagram.
func (r *ThumbnailRunner) reconcileOne(ctx context.Context, logger *slog.Logger, row *models.DiagramSet) {
	// Engines with no server-side render path (drawio / excalidraw): flip to
	// `failed` once so the reconciler stops re-selecting them; the card keeps
	// its tinted placeholder.
	if !r.cfg.Renderer.Supported(row.Engine) {
		r.terminate(logger, row.ID, models.ThumbnailFailed, "")
		return
	}

	svg, err := r.cfg.Renderer.Render(ctx, row.Engine, row.Source)
	if err != nil {
		if errors.Is(err, ErrRenderBackendUnavailable) {
			r.handleTransient(logger, row, "render: "+err.Error())
			return
		}
		// Terminal failure (bad source / oversized / unsupported).
		logger.Warn("render failed", "diagram_id", row.ID, "engine", row.Engine, "error", err)
		r.terminate(logger, row.ID, models.ThumbnailFailed, "")
		return
	}

	key := thumbnailObjectPrefix + row.ID.String() + ".svg"
	if err := r.cfg.Store.Upload(ctx, key, bytes.NewReader(svg), int64(len(svg)), "image/svg+xml"); err != nil {
		// Upload faults are transient.
		r.handleTransient(logger, row, "upload: "+err.Error())
		return
	}

	r.terminate(logger, row.ID, models.ThumbnailReady, key)
	logger.Info("thumbnail rendered", "diagram_id", row.ID, "engine", row.Engine, "bytes", len(svg))
}

// handleTransient records a transient failure for a row. The row stays
// `pending` (retried on a later tick) until the per-row retry budget is
// exhausted, after which it is given up as `failed` — bounding what would
// otherwise be an infinite retry loop for a permanently-bad source.
func (r *ThumbnailRunner) handleTransient(logger *slog.Logger, row *models.DiagramSet, reason string) {
	r.transientHits[row.ID]++
	hits := r.transientHits[row.ID]
	if hits < thumbnailMaxTransientRetries {
		logger.Warn("thumbnail transient failure, will retry",
			"diagram_id", row.ID, "engine", row.Engine, "attempt", hits, "reason", reason)
		return
	}
	logger.Warn("thumbnail giving up after transient retries",
		"diagram_id", row.ID, "engine", row.Engine, "attempts", hits, "reason", reason)
	r.terminate(logger, row.ID, models.ThumbnailFailed, "")
}

// terminate writes a terminal status and clears the row's transient counter.
func (r *ThumbnailRunner) terminate(logger *slog.Logger, id uuid.UUID, status models.DiagramThumbnailStatus, key string) {
	delete(r.transientHits, id)
	r.setStatus(logger, id, status, key)
}

// setStatus writes thumbnail status (and key) without bumping updated_at, so
// `updated_at` keeps tracking the diagram's content version — the value the
// public DTO uses for the `?v=` cache buster.
func (r *ThumbnailRunner) setStatus(logger *slog.Logger, id uuid.UUID, status models.DiagramThumbnailStatus, key string) {
	cols := map[string]any{"thumbnail_status": status}
	if key != "" {
		cols["thumbnail"] = key
	}
	if err := r.cfg.DB.Model(&models.DiagramSet{}).
		Where("id = ?", id).
		UpdateColumns(cols).Error; err != nil {
		logger.Warn("set thumbnail status failed", "diagram_id", id, "status", status, "error", err)
	}
}
