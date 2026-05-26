package worker

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
)

func newMockConn(t *testing.T) (*sql.DB, *sql.Conn, sqlmock.Sqlmock) {
	t.Helper()
	db, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock new: %v", err)
	}
	conn, err := db.Conn(context.Background())
	if err != nil {
		db.Close()
		t.Fatalf("db conn: %v", err)
	}
	return db, conn, mock
}

func TestProjectLockAcquireRelease(t *testing.T) {
	db, conn, mock := newMockConn(t)
	defer db.Close()
	defer conn.Close()

	projectID := uuid.New()
	hi, lo := projectAdvisoryLockKeys(projectID)
	w := &Worker{}

	mock.ExpectExec(`SELECT pg_advisory_lock\(\$1, \$2\)`).
		WithArgs(hi, lo).
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectQuery(`SELECT pg_advisory_unlock\(\$1, \$2\)`).
		WithArgs(hi, lo).
		WillReturnRows(sqlmock.NewRows([]string{"pg_advisory_unlock"}).AddRow(true))

	if err := w.acquireProjectLock(context.Background(), conn, projectID); err != nil {
		t.Fatalf("acquireProjectLock() error = %v", err)
	}
	if err := w.releaseProjectLock(context.Background(), conn, projectID); err != nil {
		t.Fatalf("releaseProjectLock() error = %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestReleaseProjectLockFalseFails(t *testing.T) {
	db, conn, mock := newMockConn(t)
	defer db.Close()
	defer conn.Close()

	projectID := uuid.New()
	hi, lo := projectAdvisoryLockKeys(projectID)
	w := &Worker{}

	mock.ExpectQuery(`SELECT pg_advisory_unlock\(\$1, \$2\)`).
		WithArgs(hi, lo).
		WillReturnRows(sqlmock.NewRows([]string{"pg_advisory_unlock"}).AddRow(false))

	if err := w.releaseProjectLock(context.Background(), conn, projectID); err == nil {
		t.Fatal("releaseProjectLock() error = nil, want wrong-connection failure")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestStartLockHeartbeatCancelStops(t *testing.T) {
	db, conn, mock := newMockConn(t)
	defer db.Close()
	defer conn.Close()

	origInterval := lockHeartbeatInterval
	lockHeartbeatInterval = 5 * time.Millisecond
	defer func() { lockHeartbeatInterval = origInterval }()

	mock.ExpectExec(`SELECT 1`).WillReturnResult(sqlmock.NewResult(0, 1))

	w := &Worker{}
	cancel := w.startLockHeartbeat(context.Background(), conn, uuid.New())

	deadline := time.Now().Add(200 * time.Millisecond)
	for {
		if err := mock.ExpectationsWereMet(); err == nil {
			break
		}
		if time.Now().After(deadline) {
			cancel()
			t.Fatal("heartbeat did not execute before deadline")
		}
		time.Sleep(time.Millisecond)
	}

	done := make(chan struct{})
	go func() {
		cancel()
		close(done)
	}()

	select {
	case <-done:
	case <-time.After(100 * time.Millisecond):
		t.Fatal("heartbeat cancel did not return before deadline")
	}
}
