//go:build integration

package coordination

import (
	"context"
	"database/sql"
	"os"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	_ "github.com/jackc/pgx/v5/stdlib"
)

const graphWriteLimiterTestDSNEnv = "CS_GRAPH_WRITE_LIMITER_DSN"

var graphWriteLimiterNamespaceSeq atomic.Int64

func TestGraphWriteLimiterSerializesSameProject(t *testing.T) {
	db := openGraphWriteLimiterDB(t)
	globalNamespace, projectNamespace := graphWriteLimiterTestNamespaces()
	limiter := NewGraphWriteLimiter(db, globalNamespace, projectNamespace, 2, 10*time.Millisecond)
	projectID := uuid.New()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	first, err := limiter.Acquire(ctx, projectID)
	if err != nil {
		t.Fatalf("acquire first permit: %v", err)
	}
	defer releaseGraphWritePermit(t, first)

	acquired := make(chan acquireResult, 1)
	go func() {
		permit, err := limiter.Acquire(ctx, projectID)
		acquired <- acquireResult{permit: permit, err: err}
	}()

	assertNotAcquired(t, acquired, 150*time.Millisecond, "same project permit acquired while first permit was still held")

	releaseGraphWritePermit(t, first)
	first = nil

	second := assertAcquired(t, acquired, 2*time.Second, "same project permit was not acquired after first release")
	releaseGraphWritePermit(t, second)
	assertNoGraphWriteLimiterLocks(t, db, globalNamespace, projectNamespace)
}

func TestGraphWriteLimiterAllowsDifferentProjectsInParallel(t *testing.T) {
	db := openGraphWriteLimiterDB(t)
	globalNamespace, projectNamespace := graphWriteLimiterTestNamespaces()
	limiter := NewGraphWriteLimiter(db, globalNamespace, projectNamespace, 2, 10*time.Millisecond)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	first, err := limiter.Acquire(ctx, uuid.New())
	if err != nil {
		t.Fatalf("acquire first permit: %v", err)
	}
	defer releaseGraphWritePermit(t, first)

	second, err := limiter.Acquire(ctx, uuid.New())
	if err != nil {
		t.Fatalf("acquire second permit for different project with free global slot: %v", err)
	}
	defer releaseGraphWritePermit(t, second)

	releaseGraphWritePermit(t, second)
	second = nil
	releaseGraphWritePermit(t, first)
	first = nil
	assertNoGraphWriteLimiterLocks(t, db, globalNamespace, projectNamespace)
}

func TestGraphWriteLimiterHonorsGlobalCapacity(t *testing.T) {
	db := openGraphWriteLimiterDB(t)
	globalNamespace, projectNamespace := graphWriteLimiterTestNamespaces()
	limiter := NewGraphWriteLimiter(db, globalNamespace, projectNamespace, 1, 10*time.Millisecond)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	first, err := limiter.Acquire(ctx, uuid.New())
	if err != nil {
		t.Fatalf("acquire first permit: %v", err)
	}
	defer releaseGraphWritePermit(t, first)

	acquired := make(chan acquireResult, 1)
	go func() {
		permit, err := limiter.Acquire(ctx, uuid.New())
		acquired <- acquireResult{permit: permit, err: err}
	}()

	assertNotAcquired(t, acquired, 150*time.Millisecond, "different project permit acquired while the only global slot was held")

	releaseGraphWritePermit(t, first)
	first = nil

	second := assertAcquired(t, acquired, 2*time.Second, "different project permit was not acquired after global slot release")
	releaseGraphWritePermit(t, second)
	assertNoGraphWriteLimiterLocks(t, db, globalNamespace, projectNamespace)
}

func TestGraphWriteLimiterReleaseLeavesNoResidualLocks(t *testing.T) {
	db := openGraphWriteLimiterDB(t)
	globalNamespace, projectNamespace := graphWriteLimiterTestNamespaces()
	limiter := NewGraphWriteLimiter(db, globalNamespace, projectNamespace, 1, 10*time.Millisecond)
	projectID := uuid.New()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	permit, err := limiter.Acquire(ctx, projectID)
	if err != nil {
		t.Fatalf("acquire permit: %v", err)
	}
	releaseGraphWritePermit(t, permit)
	assertNoGraphWriteLimiterLocks(t, db, globalNamespace, projectNamespace)

	permit, err = limiter.Acquire(ctx, projectID)
	if err != nil {
		t.Fatalf("reacquire same project after release: %v", err)
	}
	releaseGraphWritePermit(t, permit)
	assertNoGraphWriteLimiterLocks(t, db, globalNamespace, projectNamespace)
}

type acquireResult struct {
	permit *GraphWritePermit
	err    error
}

func openGraphWriteLimiterDB(t *testing.T) *sql.DB {
	t.Helper()

	if os.Getenv("CS_TEST_STACK") != "1" {
		t.Fatal("CS_TEST_STACK=1 required (fail-closed: refuse to run against non-test DB)")
	}
	dsn := os.Getenv(graphWriteLimiterTestDSNEnv)
	if dsn == "" {
		t.Fatalf("%s required", graphWriteLimiterTestDSNEnv)
	}

	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatalf("open postgres: %v", err)
	}
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(8)
	t.Cleanup(func() {
		_ = db.Close()
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		t.Fatalf("ping postgres: %v", err)
	}
	return db
}

func graphWriteLimiterTestNamespaces() (int64, int64) {
	seq := graphWriteLimiterNamespaceSeq.Add(1)
	base := int64(52000 + seq*10)
	return base, base + 1
}

func assertNotAcquired(t *testing.T, acquired <-chan acquireResult, wait time.Duration, message string) {
	t.Helper()

	select {
	case result := <-acquired:
		if result.err != nil {
			t.Fatalf("unexpected acquire error while checking blocking behavior: %v", result.err)
		}
		releaseGraphWritePermit(t, result.permit)
		t.Fatal(message)
	case <-time.After(wait):
	}
}

func assertAcquired(t *testing.T, acquired <-chan acquireResult, wait time.Duration, message string) *GraphWritePermit {
	t.Helper()

	select {
	case result := <-acquired:
		if result.err != nil {
			t.Fatalf("acquire returned error: %v", result.err)
		}
		if result.permit == nil {
			t.Fatal("acquire returned nil permit without error")
		}
		return result.permit
	case <-time.After(wait):
		t.Fatal(message)
		return nil
	}
}

func releaseGraphWritePermit(t *testing.T, permit *GraphWritePermit) {
	t.Helper()

	if permit == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := permit.Release(ctx); err != nil {
		t.Fatalf("release graph write permit: %v", err)
	}
}

func assertNoGraphWriteLimiterLocks(t *testing.T, db *sql.DB, globalNamespace int64, projectNamespace int64) {
	t.Helper()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var count int
	if err := db.QueryRowContext(ctx, `
SELECT count(*)
FROM pg_locks
WHERE locktype = 'advisory'
  AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
  AND classid::bigint IN ($1, $2)
`, globalNamespace, projectNamespace).Scan(&count); err != nil {
		t.Fatalf("count advisory locks: %v", err)
	}
	if count != 0 {
		t.Fatalf("expected no residual advisory locks for namespaces %d/%d, got %d", globalNamespace, projectNamespace, count)
	}
}
