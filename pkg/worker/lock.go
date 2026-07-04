package worker

import (
	"context"
	"database/sql"
	"fmt"
	"hash/fnv"
	"log/slog"
	"time"

	"github.com/google/uuid"
)

var lockHeartbeatInterval = 60 * time.Second

func projectAdvisoryLockKey(projectID uuid.UUID) int64 {
	h := fnv.New64a()
	_, _ = h.Write(projectID[:])
	return int64(h.Sum64())
}

func (w *Worker) acquireProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	key := projectAdvisoryLockKey(projectID)
	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", key); err != nil {
		return fmt.Errorf("acquire project advisory lock: %w", err)
	}
	return nil
}

func (w *Worker) releaseProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	key := projectAdvisoryLockKey(projectID)
	var ok bool
	if err := conn.QueryRowContext(ctx, "SELECT pg_advisory_unlock($1)", key).Scan(&ok); err != nil {
		return fmt.Errorf("release project advisory lock: %w", err)
	}
	if !ok {
		return fmt.Errorf("pg_advisory_unlock returned false (wrong connection?)")
	}
	return nil
}

func (w *Worker) startLockHeartbeat(parent context.Context, conn *sql.Conn, projectID uuid.UUID) context.CancelFunc {
	hbCtx, cancel := context.WithCancel(parent)
	logger := w.logger
	if logger == nil {
		logger = slog.Default()
	}

	go func() {
		ticker := time.NewTicker(lockHeartbeatInterval)
		defer ticker.Stop()
		for {
			select {
			case <-hbCtx.Done():
				return
			case <-ticker.C:
				if _, err := conn.ExecContext(hbCtx, "SELECT 1"); err != nil {
					logger.Warn("project lock heartbeat failed; lock may be lost",
						"project_id", projectID,
						"error", err,
					)
				}
			}
		}
	}()

	return cancel
}
