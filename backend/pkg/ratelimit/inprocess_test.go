package ratelimit

import (
	"context"
	"testing"
	"time"
)

func TestInProcessStoreTokenBucketSemantics(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(100, 0)
	store := NewInProcessStore()
	store.now = func() time.Time { return now }

	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), true, false)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), true, false)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), false, false)

	now = now.Add(500 * time.Millisecond)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), false, false)

	now = now.Add(500 * time.Millisecond)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), true, false)

	now = now.Add(10 * time.Second)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), true, false)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), true, false)
	assertDecision(t, store.Allow(ctx, "scope", "user-a", 1, 2), false, false)
}

func TestInProcessStoreIsolatesScopeAndKey(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(200, 0)
	store := NewInProcessStore()
	store.now = func() time.Time { return now }

	assertDecision(t, store.Allow(ctx, "scope-a", "same-key", 1, 1), true, false)
	assertDecision(t, store.Allow(ctx, "scope-a", "same-key", 1, 1), false, false)
	assertDecision(t, store.Allow(ctx, "scope-b", "same-key", 1, 1), true, false)
	assertDecision(t, store.Allow(ctx, "scope-a", "other-key", 1, 1), true, false)
}

func TestInProcessStoreCleanupRemovesExpiredEntries(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(300, 0)
	store := NewInProcessStore()
	store.now = func() time.Time { return now }
	store.cleanupInterval = time.Second
	store.entryTTL = time.Second

	assertDecision(t, store.Allow(ctx, "scope", "old", 1, 1), true, false)
	if _, ok := store.entries[inProcessEntryKey("scope", "old")]; !ok {
		t.Fatal("old entry missing before cleanup")
	}

	now = now.Add(2 * time.Second)
	assertDecision(t, store.Allow(ctx, "scope", "new", 1, 1), true, false)
	if _, ok := store.entries[inProcessEntryKey("scope", "old")]; ok {
		t.Fatal("old entry still present after cleanup")
	}
}

func TestNoopQuotaStoreAlwaysAllows(t *testing.T) {
	allowed, remaining, err := NewNoopQuotaStore().Consume(context.Background(), "subject", "resource", 10)
	if err != nil {
		t.Fatalf("Consume() error = %v", err)
	}
	if !allowed {
		t.Fatal("Consume() allowed = false, want true")
	}
	if remaining != 0 {
		t.Fatalf("Consume() remaining = %d, want 0", remaining)
	}
}

func assertDecision(t *testing.T, got Decision, wantAllowed, wantFailOpen bool) {
	t.Helper()
	if got.Allowed != wantAllowed || got.FailOpen != wantFailOpen {
		t.Fatalf("decision = %+v, want allowed=%t failOpen=%t", got, wantAllowed, wantFailOpen)
	}
}
