package worker

import (
	"context"
	"log/slog"
)

type progressUpdater interface {
	UpdateProgress(ctx context.Context, jobID string, progress int) error
}

type jobProgressReporter struct {
	updater      progressUpdater
	jobID        string
	logger       *slog.Logger
	lastReported int
}

func newJobProgressReporter(updater progressUpdater, jobID string, logger *slog.Logger, initialProgress int) *jobProgressReporter {
	return &jobProgressReporter{
		updater:      updater,
		jobID:        jobID,
		logger:       logger,
		lastReported: initialProgress,
	}
}

func (r *jobProgressReporter) report(ctx context.Context, progress int) {
	if r == nil || r.updater == nil || progress <= r.lastReported {
		return
	}
	if err := r.updater.UpdateProgress(ctx, r.jobID, progress); err != nil {
		if r.logger != nil {
			r.logger.Warn("failed to update graph write progress", "job_id", r.jobID, "progress", progress, "error", err)
		}
		return
	}
	r.lastReported = progress
}
