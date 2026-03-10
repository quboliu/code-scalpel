// Package coordination provides cross-worker coordination primitives.
package coordination

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// GraphWriteLimiter coordinates Neo4j write concurrency across workers using
// PostgreSQL advisory locks.
type GraphWriteLimiter struct {
	db           *sql.DB
	namespace    int64
	maxSlots     int
	pollInterval time.Duration
}

// GraphWritePermit represents one acquired write slot.
type GraphWritePermit struct {
	conn      *sql.Conn
	namespace int64
	slot      int
}

// NewGraphWriteLimiter creates a new graph write limiter.
func NewGraphWriteLimiter(db *sql.DB, namespace int64, maxSlots int, pollInterval time.Duration) *GraphWriteLimiter {
	if maxSlots < 1 {
		maxSlots = 1
	}
	if pollInterval <= 0 {
		pollInterval = time.Second
	}
	return &GraphWriteLimiter{
		db:           db,
		namespace:    namespace,
		maxSlots:     maxSlots,
		pollInterval: pollInterval,
	}
}

// Acquire blocks until a graph write slot is available or the context is cancelled.
func (l *GraphWriteLimiter) Acquire(ctx context.Context) (*GraphWritePermit, error) {
	for {
		conn, err := l.db.Conn(ctx)
		if err != nil {
			return nil, fmt.Errorf("open advisory lock connection: %w", err)
		}

		for slot := 0; slot < l.maxSlots; slot++ {
			ok, err := tryAdvisoryLock(ctx, conn, l.namespace, slot)
			if err != nil {
				_ = conn.Close()
				return nil, fmt.Errorf("try advisory lock slot %d: %w", slot, err)
			}
			if ok {
				return &GraphWritePermit{
					conn:      conn,
					namespace: l.namespace,
					slot:      slot,
				}, nil
			}
		}

		_ = conn.Close()

		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(l.pollInterval):
		}
	}
}

// Slot returns the acquired slot number.
func (p *GraphWritePermit) Slot() int {
	return p.slot
}

// Release releases the advisory lock and closes the dedicated connection.
func (p *GraphWritePermit) Release(ctx context.Context) error {
	if p == nil || p.conn == nil {
		return nil
	}

	defer func() {
		_ = p.conn.Close()
		p.conn = nil
	}()

	var unlocked bool
	if err := p.conn.QueryRowContext(ctx,
		"SELECT pg_advisory_unlock($1, $2)",
		p.namespace,
		p.slot,
	).Scan(&unlocked); err != nil {
		return fmt.Errorf("unlock advisory lock slot %d: %w", p.slot, err)
	}
	if !unlocked {
		return fmt.Errorf("advisory lock slot %d was not held", p.slot)
	}
	return nil
}

func tryAdvisoryLock(ctx context.Context, conn *sql.Conn, namespace int64, slot int) (bool, error) {
	var locked bool
	if err := conn.QueryRowContext(ctx,
		"SELECT pg_try_advisory_lock($1, $2)",
		namespace,
		slot,
	).Scan(&locked); err != nil {
		return false, err
	}
	return locked, nil
}
