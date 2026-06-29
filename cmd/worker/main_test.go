package main

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestRetryDependencyRetriesUntilSuccess(t *testing.T) {
	calls := 0
	err := retryDependency(context.Background(), 3, 0, nil, "test dependency", func(context.Context) error {
		calls++
		if calls < 3 {
			return errors.New("not ready")
		}
		return nil
	})
	if err != nil {
		t.Fatalf("retryDependency() error = %v, want nil", err)
	}
	if calls != 3 {
		t.Fatalf("calls = %d, want 3", calls)
	}
}

func TestRetryDependencyReturnsLastError(t *testing.T) {
	firstErr := errors.New("first failure")
	lastErr := errors.New("last failure")
	calls := 0
	err := retryDependency(context.Background(), 2, 0, nil, "test dependency", func(context.Context) error {
		calls++
		if calls == 1 {
			return firstErr
		}
		return lastErr
	})
	if !errors.Is(err, lastErr) {
		t.Fatalf("retryDependency() error = %v, want wrapping %v", err, lastErr)
	}
	if calls != 2 {
		t.Fatalf("calls = %d, want 2", calls)
	}
}

func TestRetryDependencyHonorsContextCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	calls := 0
	err := retryDependency(ctx, 2, time.Hour, nil, "test dependency", func(context.Context) error {
		calls++
		cancel()
		return errors.New("not ready")
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("retryDependency() error = %v, want context.Canceled", err)
	}
	if calls != 1 {
		t.Fatalf("calls = %d, want 1", calls)
	}
}
