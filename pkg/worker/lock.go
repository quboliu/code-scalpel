package worker

import (
	"context"
	"database/sql"
	"encoding/binary"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
)

var lockHeartbeatInterval = 60 * time.Second

func projectAdvisoryLockKeys(projectID uuid.UUID) (int64, int64) {
	raw := projectID[:]
	hi := int64(binary.BigEndian.Uint64(raw[0:8]))
	lo := int64(binary.BigEndian.Uint64(raw[8:16]))
	return hi, lo
}

func (w *Worker) acquireProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	hi, lo := projectAdvisoryLockKeys(projectID)
	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1, $2)", hi, lo); err != nil {
		return fmt.Errorf("acquire project advisory lock: %w", err)
	}
	return nil
}

func (w *Worker) releaseProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	hi, lo := projectAdvisoryLockKeys(projectID)
	var ok bool
	if err := conn.QueryRowContext(ctx, "SELECT pg_advisory_unlock($1, $2)", hi, lo).Scan(&ok); err != nil {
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
