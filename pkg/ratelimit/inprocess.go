package ratelimit

import (
	"context"
	"math"
	"sync"
	"time"
)

type inProcessEntry struct {
	tokens     float64
	lastSeenAt time.Time
	lastRefill time.Time
}

// InProcessStore 是原 HTTP middleware 令牌桶逻辑的平移版。
type InProcessStore struct {
	mu              sync.Mutex
	entries         map[string]*inProcessEntry
	cleanupInterval time.Duration
	entryTTL        time.Duration
	lastCleanupAt   time.Time
	now             func() time.Time
}

// NewInProcessStore 创建进程内限流存储。
func NewInProcessStore() *InProcessStore {
	return &InProcessStore{
		entries:         make(map[string]*inProcessEntry),
		cleanupInterval: 5 * time.Minute,
		entryTTL:        15 * time.Minute,
		now:             time.Now,
	}
}

func (s *InProcessStore) Allow(_ context.Context, scope, key string, rps float64, burst int) Decision {
	if s == nil {
		return Decision{Allowed: true, FailOpen: true}
	}
	rps, burst = normalizeLimits(rps, burst)
	now := s.now()
	entryKey := inProcessEntryKey(scope, key)

	s.mu.Lock()
	defer s.mu.Unlock()

	if now.Sub(s.lastCleanupAt) >= s.cleanupInterval {
		for k, entry := range s.entries {
			if now.Sub(entry.lastSeenAt) > s.entryTTL {
				delete(s.entries, k)
			}
		}
		s.lastCleanupAt = now
	}

	entry, ok := s.entries[entryKey]
	if !ok {
		entry = &inProcessEntry{
			tokens:     float64(burst),
			lastRefill: now,
		}
		s.entries[entryKey] = entry
	}

	elapsed := now.Sub(entry.lastRefill).Seconds()
	if elapsed > 0 {
		entry.tokens = math.Min(float64(burst), entry.tokens+elapsed*rps)
		entry.lastRefill = now
	}
	entry.lastSeenAt = now
	if entry.tokens < 1 {
		return Decision{Allowed: false}
	}
	entry.tokens -= 1
	return Decision{Allowed: true}
}

func inProcessEntryKey(scope, key string) string {
	return scope + "\x00" + key
}
