// Package coordination provides cross-worker coordination primitives.
package coordination

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"hash/fnv"
	"time"

	"github.com/google/uuid"
)

// GraphWriteLimiter coordinates Neo4j write concurrency across workers using
// PostgreSQL advisory locks.
type GraphWriteLimiter struct {
	db               *sql.DB
	namespace        int64
	projectNamespace int64
	maxSlots         int
	pollInterval     time.Duration
}

// GraphWritePermit represents one acquired write slot.
type GraphWritePermit struct {
	conn             *sql.Conn
	namespace        int64
	projectNamespace int64
	slot             int
	projectKey       int32
}

// NewGraphWriteLimiter creates a new graph write limiter.
func NewGraphWriteLimiter(db *sql.DB, namespace int64, projectNamespace int64, maxSlots int, pollInterval time.Duration) *GraphWriteLimiter {
	if maxSlots < 1 {
		maxSlots = 1
	}
	if pollInterval <= 0 {
		pollInterval = time.Second
	}
	return &GraphWriteLimiter{
		db:               db,
		namespace:        namespace,
		projectNamespace: projectNamespace,
		maxSlots:         maxSlots,
		pollInterval:     pollInterval,
	}
}

// Acquire blocks until a graph write slot and per-project permit are available
// or the context is canceled.
func (l *GraphWriteLimiter) Acquire(ctx context.Context, projectID uuid.UUID) (*GraphWritePermit, error) {
	projectKey := int32(fnv32a(projectID[:]))

	for {
		conn, err := l.db.Conn(ctx)
		if err != nil {
			return nil, fmt.Errorf("open advisory lock connection: %w", err)
		}

		slot := -1
		for s := 0; s < l.maxSlots; s++ {
			ok, err := tryAdvisoryLock(ctx, conn, l.namespace, int32(s))
			if err != nil {
				_ = conn.Close()
				return nil, fmt.Errorf("try advisory lock slot %d: %w", s, err)
			}
			if ok {
				slot = s
				break
			}
		}

		if slot == -1 {
			_ = conn.Close()

			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(l.pollInterval):
			}
			continue
		}

		projectLocked, err := tryAdvisoryLock(ctx, conn, l.projectNamespace, projectKey)
		if err != nil {
			unlocked, unlockErr := unlockAdvisoryLock(context.Background(), conn, l.namespace, int32(slot))
			_ = conn.Close()
			if unlockErr != nil {
				return nil, fmt.Errorf("try project advisory lock %d: %w; additionally failed to unlock slot %d: %v", projectKey, err, slot, unlockErr)
			}
			if !unlocked {
				return nil, fmt.Errorf("try project advisory lock %d: %w; additionally slot %d was not held", projectKey, err, slot)
			}
			return nil, fmt.Errorf("try project advisory lock %d: %w", projectKey, err)
		}

		if !projectLocked {
			if unlocked, err := unlockAdvisoryLock(context.Background(), conn, l.namespace, int32(slot)); err != nil {
				_ = conn.Close()
				return nil, fmt.Errorf("unlock advisory lock slot %d after project lock miss: %w", slot, err)
			} else if !unlocked {
				_ = conn.Close()
				return nil, fmt.Errorf("advisory lock slot %d was not held after project lock miss", slot)
			}

			_ = conn.Close()

			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(l.pollInterval):
			}
			continue
		}

		return &GraphWritePermit{
			conn:             conn,
			namespace:        l.namespace,
			projectNamespace: l.projectNamespace,
			slot:             slot,
			projectKey:       projectKey,
		}, nil
	}
}

func fnv32a(data []byte) uint32 {
	h := fnv.New32a()
	_, _ = h.Write(data)
	return h.Sum32()
}

func tryAdvisoryLock(ctx context.Context, conn *sql.Conn, namespace int64, key int32) (bool, error) {
	var locked bool
	if err := conn.QueryRowContext(ctx,
		"SELECT pg_try_advisory_lock($1::integer, $2::integer)",
		namespace,
		key,
	).Scan(&locked); err != nil {
		return false, err
	}
	return locked, nil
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

	var releaseErrs []error
	projectUnlocked, err := unlockAdvisoryLock(ctx, p.conn, p.projectNamespace, p.projectKey)
	if err != nil {
		releaseErrs = append(releaseErrs, fmt.Errorf("unlock project advisory lock %d: %w", p.projectKey, err))
	} else if !projectUnlocked {
		releaseErrs = append(releaseErrs, fmt.Errorf("project advisory lock %d was not held", p.projectKey))
	}

	slotUnlocked, err := unlockAdvisoryLock(ctx, p.conn, p.namespace, int32(p.slot))
	if err != nil {
		releaseErrs = append(releaseErrs, fmt.Errorf("unlock advisory lock slot %d: %w", p.slot, err))
	} else if !slotUnlocked {
		releaseErrs = append(releaseErrs, fmt.Errorf("advisory lock slot %d was not held", p.slot))
	}

	return errors.Join(releaseErrs...)
}

func unlockAdvisoryLock(ctx context.Context, conn *sql.Conn, namespace int64, key int32) (bool, error) {
	var unlocked bool
	if err := conn.QueryRowContext(ctx,
		"SELECT pg_advisory_unlock($1::integer, $2::integer)",
		namespace,
		key,
	).Scan(&unlocked); err != nil {
		return false, err
	}
	return unlocked, nil
}
