package ratelimit

import (
	"context"
	"testing"
	"time"
)

func TestRedisStoreTokenBucketSemantics(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(1000, 0)
	scripter := newScriptSimulator()
	store := NewRedisStore(scripter, NewInProcessStore())
	store.now = func() time.Time { return now }

	const (
		scope = "scope"
		key   = "user"
		rps   = 1
		burst = 3
	)

	for i := 0; i < burst; i++ {
		assertDecision(t, store.Allow(ctx, scope, key, rps, burst), true, false)
	}
	assertDecision(t, store.Allow(ctx, scope, key, rps, burst), false, false)

	bucketKey := redisKey(scope, key)
	if scripter.lastKey != bucketKey {
		t.Fatalf("redis key = %q, want %q", scripter.lastKey, bucketKey)
	}
	if scripter.lastTTLMS <= 0 {
		t.Fatalf("ttl ms = %d, want > 0", scripter.lastTTLMS)
	}

	now = now.Add(time.Second)
	assertDecision(t, store.Allow(ctx, scope, key, rps, burst), true, false)
	assertDecision(t, store.Allow(ctx, scope, key, rps, burst), false, false)
}

func TestRedisStoreLuaMatchesInProcess(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(2000, 0)
	inProcess := NewInProcessStore()
	inProcess.now = func() time.Time { return now }
	redisStore := NewRedisStore(newScriptSimulator(), NewInProcessStore())
	redisStore.now = func() time.Time { return now }

	steps := []struct {
		name        string
		advance     time.Duration
		scope       string
		key         string
		rps         float64
		burst       int
		wantAllowed bool
	}{
		{name: "decimal burst token 1", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: true},
		{name: "decimal burst token 2", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: true},
		{name: "decimal exhausted", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: false},
		{name: "same scope other key isolated", scope: "scope-a", key: "user-b", rps: 1.5, burst: 1, wantAllowed: true},
		{name: "same scope other key exhausted", scope: "scope-a", key: "user-b", rps: 1.5, burst: 1, wantAllowed: false},
		{name: "other scope same key isolated", scope: "scope-b", key: "user-a", rps: 1.5, burst: 1, wantAllowed: true},
		{name: "partial decimal refill under one token", advance: 500 * time.Millisecond, scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: false},
		{name: "partial decimal refill reaches one token", advance: 200 * time.Millisecond, scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: true},
		{name: "post refill exhausted", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: false},
		{name: "cross second refill token 1", advance: 2 * time.Second, scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: true},
		{name: "cross second refill token 2", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: true},
		{name: "cross second exhausted again", scope: "scope-a", key: "user-a", rps: 1.5, burst: 2, wantAllowed: false},
	}

	for i, step := range steps {
		if step.advance > 0 {
			now = now.Add(step.advance)
		}

		gotMemory := inProcess.Allow(ctx, step.scope, step.key, step.rps, step.burst)
		gotRedis := redisStore.Allow(ctx, step.scope, step.key, step.rps, step.burst)
		if gotMemory != gotRedis {
			t.Fatalf("step %d %q decision mismatch: memory=%+v redis=%+v", i, step.name, gotMemory, gotRedis)
		}
		assertDecision(t, gotRedis, step.wantAllowed, false)
	}
}
