package worker

import (
	"context"
	"database/sql"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func newMockGorm(t *testing.T) (*gorm.DB, sqlmock.Sqlmock, *sql.DB) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock new: %v", err)
	}
	db, err := gorm.Open(postgres.New(postgres.Config{
		Conn:                 sqlDB,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		sqlDB.Close()
		t.Fatalf("gorm open: %v", err)
	}
	return db, mock, sqlDB
}

func TestSaveFingerprintsLoadPatchGuardRejectsEmptySet(t *testing.T) {
	run := &models.AnalysisRun{ID: uuid.New(), StartedAt: time.Now()}
	existing := map[string]*models.ProjectFileFingerprint{
		"a.go": {ContentHash: "hash-a"},
	}

	err := saveFingerprintsLoadPatch(context.Background(), &gorm.DB{}, run, uuid.New(), existing, nil)
	if err == nil {
		t.Fatal("saveFingerprintsLoadPatch() error = nil, want guard rejection")
	}
	if !strings.Contains(err.Error(), "refusing to save empty fingerprints") {
		t.Fatalf("saveFingerprintsLoadPatch() error = %v, want guard rejection", err)
	}
}

func TestSaveFingerprintsLoadPatchUpsertThenDeleteByLastSeen(t *testing.T) {
	db, mock, sqlDB := newMockGorm(t)
	defer sqlDB.Close()

	projectID := uuid.New()
	run := &models.AnalysisRun{
		ID:        uuid.New(),
		StartedAt: time.Date(2026, 5, 25, 23, 40, 0, 0, time.UTC),
	}
	newFps := map[string]*models.ProjectFileFingerprint{
		"a.go": {
			FilePath:      "a.go",
			Language:      "go",
			ContentHash:   strings.Repeat("a", 64),
			SchemaVersion: 1,
		},
	}

	mock.ExpectBegin()
	mock.ExpectQuery(`INSERT INTO "project_file_fingerprints".*ON CONFLICT \("project_id","file_path"\) DO UPDATE SET .*RETURNING "id"`).
		WithArgs(
			projectID,
			"a.go",
			"go",
			strings.Repeat("a", 64),
			sqlmock.AnyArg(),
			run.ID,
			1,
			sqlmock.AnyArg(),
			sqlmock.AnyArg(),
		).
		WillReturnRows(sqlmock.NewRows([]string{"id", "last_seen_at", "created_at", "updated_at"}).
			AddRow(int64(1), time.Now(), time.Now(), time.Now()))
	mock.ExpectExec(`DELETE FROM "project_file_fingerprints" WHERE project_id = \$1 AND last_seen_at < \$2`).
		WithArgs(projectID, run.StartedAt).
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	if err := saveFingerprintsLoadPatch(context.Background(), db, run, projectID, nil, newFps); err != nil {
		t.Fatalf("saveFingerprintsLoadPatch() error = %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}
