package worker

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type mockGraphClient struct {
	writeCalls int
	writeErr   error
	writeStats *neo4jclient.IncrementalWriteStats
}

func (m *mockGraphClient) WriteIRIncremental(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(neo4jclient.WriteProgress)) (*neo4jclient.IncrementalWriteStats, error) {
	m.writeCalls++
	if m.writeErr != nil {
		return nil, m.writeErr
	}
	if m.writeStats != nil {
		return m.writeStats, nil
	}
	return &neo4jclient.IncrementalWriteStats{}, nil
}

func (m *mockGraphClient) GetLatestSnapshotVersion(ctx context.Context, projectID string) (int, error) {
	return 0, nil
}

func (m *mockGraphClient) CreateSnapshot(ctx context.Context, snap *neo4jclient.Snapshot) error {
	return nil
}

func newMockGormNoDefaultTx(t *testing.T) (*gorm.DB, sqlmock.Sqlmock, *sql.DB) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock new: %v", err)
	}
	db, err := gorm.Open(postgres.New(postgres.Config{
		Conn:                 sqlDB,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger:                   logger.Default.LogMode(logger.Silent),
		SkipDefaultTransaction:   true,
		DisableNestedTransaction: true,
	})
	if err != nil {
		sqlDB.Close()
		t.Fatalf("gorm open: %v", err)
	}
	return db, mock, sqlDB
}

func newExecutorTestWorker(db *gorm.DB, sqlDB *sql.DB, graph graphClient) *Worker {
	return &Worker{
		cfg:      config.WorkerConfig{IncrementalEnabled: true},
		db:       db,
		sqlDB:    sqlDB,
		neo4j:    graph,
		language: "go",
		logger:   slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelError})),
		acquireProjectLockFunc: func(context.Context, *sql.Conn, uuid.UUID) error {
			return nil
		},
		releaseProjectLockFunc: func(context.Context, *sql.Conn, uuid.UUID) error {
			return nil
		},
		startLockHeartbeatFunc: func(context.Context, *sql.Conn, uuid.UUID) context.CancelFunc {
			return func() {}
		},
		closeProjectConnFunc: func(conn *sql.Conn) error {
			return conn.Close()
		},
		downloadSourceFunc: func(context.Context, *models.Job) (string, func(), error) {
			return tTempDir(), func() {}, nil
		},
		runAnalyzerFunc: func(context.Context, string, *models.Job) (*irv1.AnalysisResult, error) {
			return &irv1.AnalysisResult{Language: "go"}, nil
		},
	}
}

func tTempDir() string {
	return os.TempDir()
}

func testJob() *models.Job {
	return &models.Job{
		ID:         uuid.New(),
		ProjectID:  uuid.New(),
		Language:   "go",
		CommitHash: "commit-abc",
	}
}

func expectAnalysisRunCreate(mock sqlmock.Sqlmock) {
	expectAnalysisRunRetryCleanup(mock)
	mock.ExpectQuery(`INSERT INTO "analysis_runs"`).
		WillReturnRows(sqlmock.NewRows([]string{"created_at", "updated_at"}).AddRow(time.Now(), time.Now()))
}

func expectAnalysisRunRetryCleanup(mock sqlmock.Sqlmock) {
	mock.ExpectExec(`DELETE FROM "analysis_runs" WHERE job_id = \$1`).
		WillReturnResult(sqlmock.NewResult(0, 0))
}

func expectAnalysisRunUpdate(mock sqlmock.Sqlmock) {
	mock.ExpectExec(`UPDATE "analysis_runs" SET .* WHERE "id" = `).
		WillReturnResult(sqlmock.NewResult(0, 1))
}

func fingerprintRows(projectID uuid.UUID, runID uuid.UUID, rows ...models.ProjectFileFingerprint) *sqlmock.Rows {
	result := sqlmock.NewRows([]string{
		"id",
		"project_id",
		"file_path",
		"language",
		"content_hash",
		"last_seen_at",
		"last_analyzed_at",
		"last_analyzed_run",
		"schema_version",
		"created_at",
		"updated_at",
	})
	now := time.Now()
	for i, row := range rows {
		if row.ProjectID == uuid.Nil {
			row.ProjectID = projectID
		}
		if row.LastAnalyzedRun == uuid.Nil {
			row.LastAnalyzedRun = runID
		}
		result.AddRow(int64(i+1), row.ProjectID, row.FilePath, row.Language, row.ContentHash, now, now, row.LastAnalyzedRun, row.SchemaVersion, now, now)
	}
	return result
}

func expectLoadFingerprints(mock sqlmock.Sqlmock, rows *sqlmock.Rows) {
	mock.ExpectQuery(`SELECT .* FROM "project_file_fingerprints" WHERE project_id = \$1`).
		WillReturnRows(rows)
}

func expectCAS(mock sqlmock.Sqlmock, rowsAffected int64) {
	mock.ExpectExec(regexp.QuoteMeta(`UPDATE projects`)).
		WillReturnResult(sqlmock.NewResult(0, rowsAffected))
}

func TestExecuteJobFeatureFlagOffUsesLegacyPath(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	calledLegacy := false
	w := &Worker{
		cfg:   config.WorkerConfig{IncrementalEnabled: false},
		db:    db,
		sqlDB: sqlDB,
		executeJobLegacyFunc: func(context.Context, *models.Job) error {
			calledLegacy = true
			return nil
		},
	}

	if err := w.executeJob(context.Background(), testJob()); err != nil {
		t.Fatalf("executeJob() error = %v", err)
	}
	if !calledLegacy {
		t.Fatal("executeJob() did not call legacy path with feature flag off")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unexpected analysis_run SQL with feature flag off: %v", err)
	}
}

func TestAnalyzeWithFingerprintSkipBumpsLastSeenOnly(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	graph := &mockGraphClient{}
	w := newExecutorTestWorker(db, sqlDB, graph)
	job := testJob()
	hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
	runID := uuid.New()
	newFps := map[string]*models.ProjectFileFingerprint{
		"a.go": {FilePath: "a.go", Language: "go", ContentHash: hash, SchemaVersion: currentFingerprintSchemaVersion},
	}
	w.computeFingerprintsForIRFunc = func(context.Context, string, *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
		return newFps, nil
	}

	expectAnalysisRunCreate(mock)
	mock.ExpectBegin()
	expectLoadFingerprints(mock, fingerprintRows(job.ProjectID, runID, models.ProjectFileFingerprint{
		FilePath:      "a.go",
		Language:      "go",
		ContentHash:   hash,
		SchemaVersion: currentFingerprintSchemaVersion,
	}))
	mock.ExpectExec(`UPDATE "project_file_fingerprints" SET .*last_seen_at.*updated_at.* WHERE project_id = \$3`).
		WillReturnResult(sqlmock.NewResult(0, 1))
	expectAnalysisRunUpdate(mock)
	expectCAS(mock, 1)
	mock.ExpectCommit()

	if err := w.AnalyzeWithFingerprint(context.Background(), job); err != nil {
		t.Fatalf("AnalyzeWithFingerprint() error = %v", err)
	}
	if graph.writeCalls != 0 {
		t.Fatalf("WriteIRIncremental calls = %d, want 0", graph.writeCalls)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestAnalyzeWithFingerprintFullWritesGraphAndSavesFingerprints(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	graph := &mockGraphClient{}
	w := newExecutorTestWorker(db, sqlDB, graph)
	job := testJob()
	hash := "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
	w.computeFingerprintsForIRFunc = func(context.Context, string, *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
		return map[string]*models.ProjectFileFingerprint{
			"a.go": {FilePath: "a.go", Language: "go", ContentHash: hash, SchemaVersion: currentFingerprintSchemaVersion},
		}, nil
	}

	expectAnalysisRunCreate(mock)
	mock.ExpectBegin()
	expectLoadFingerprints(mock, fingerprintRows(job.ProjectID, uuid.New()))
	expectAnalysisRunUpdate(mock)
	mock.ExpectQuery(`INSERT INTO "project_file_fingerprints".*ON CONFLICT \("project_id","file_path"\) DO UPDATE SET .*RETURNING "id"`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "last_seen_at", "last_analyzed_at", "created_at", "updated_at"}).
			AddRow(int64(1), time.Now(), time.Now(), time.Now(), time.Now()))
	mock.ExpectExec(`DELETE FROM "project_file_fingerprints" WHERE project_id = \$1 AND last_seen_at < \$2`).
		WillReturnResult(sqlmock.NewResult(0, 0))
	expectAnalysisRunUpdate(mock)
	expectCAS(mock, 1)
	mock.ExpectCommit()

	if err := w.AnalyzeWithFingerprint(context.Background(), job); err != nil {
		t.Fatalf("AnalyzeWithFingerprint() error = %v", err)
	}
	if graph.writeCalls != 1 {
		t.Fatalf("WriteIRIncremental calls = %d, want 1", graph.writeCalls)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestAnalyzeWithFingerprintWriteFailureMarksRunFullFailed(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	graph := &mockGraphClient{writeErr: errors.New("neo4j down")}
	w := newExecutorTestWorker(db, sqlDB, graph)
	job := testJob()
	w.computeFingerprintsForIRFunc = func(context.Context, string, *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
		return map[string]*models.ProjectFileFingerprint{
			"a.go": {FilePath: "a.go", Language: "go", ContentHash: "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc", SchemaVersion: currentFingerprintSchemaVersion},
		}, nil
	}

	expectAnalysisRunCreate(mock)
	mock.ExpectBegin()
	expectLoadFingerprints(mock, fingerprintRows(job.ProjectID, uuid.New()))
	expectAnalysisRunUpdate(mock)
	expectAnalysisRunUpdate(mock)
	mock.ExpectRollback()
	expectAnalysisRunUpdate(mock)

	err := w.AnalyzeWithFingerprint(context.Background(), job)
	if err == nil {
		t.Fatal("AnalyzeWithFingerprint() error = nil, want Neo4j write error")
	}
	if graph.writeCalls != 1 {
		t.Fatalf("WriteIRIncremental calls = %d, want 1", graph.writeCalls)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestWriteIRIncrementalForRunStoresLayoutChangeStats(t *testing.T) {
	stats := &neo4jclient.IncrementalWriteStats{AddedNodeIDs: []string{"n1"}}
	graph := &mockGraphClient{writeStats: stats}
	w := &Worker{
		neo4j:    graph,
		language: "go",
		logger:   slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelError})),
	}
	job := testJob()

	if err := w.writeIRIncrementalForRun(context.Background(), job, &irv1.AnalysisResult{Language: "go"}); err != nil {
		t.Fatalf("writeIRIncrementalForRun() error = %v", err)
	}
	got, ok := w.layoutChangeStats.Load(job.ID)
	if !ok {
		t.Fatal("layout change stats not stored")
	}
	if got.(*neo4jclient.IncrementalWriteStats).AddedNodeIDs[0] != "n1" {
		t.Fatalf("stored stats mismatch: %#v", got)
	}
}

func TestComputeFingerprintsForIRInfersPerFileLanguageWhenGlobalIsRuntimeLabel(t *testing.T) {
	sourceDir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(sourceDir, "cmd"), 0o755); err != nil {
		t.Fatalf("mkdir cmd: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(sourceDir, "scripts"), 0o755); err != nil {
		t.Fatalf("mkdir scripts: %v", err)
	}
	if err := os.WriteFile(filepath.Join(sourceDir, "cmd", "main.go"), []byte("package main\n"), 0o644); err != nil {
		t.Fatalf("write go file: %v", err)
	}
	if err := os.WriteFile(filepath.Join(sourceDir, "scripts", "task.py"), []byte("print('ok')\n"), 0o644); err != nil {
		t.Fatalf("write python file: %v", err)
	}

	w := &Worker{language: "polyglot"}
	got, err := w.computeFingerprintsForIR(context.Background(), sourceDir, &irv1.AnalysisResult{
		Language: "polyglot",
		Nodes: []*irv1.Node{
			{Id: "go:file", Location: &irv1.Location{FilePath: "cmd/main.go"}},
			{Id: "py:file", Location: &irv1.Location{FilePath: "scripts/task.py"}},
		},
	})
	if err != nil {
		t.Fatalf("computeFingerprintsForIR returned error: %v", err)
	}
	if got["cmd/main.go"].Language != "go" {
		t.Fatalf("cmd/main.go language = %q, want go", got["cmd/main.go"].Language)
	}
	if got["scripts/task.py"].Language != "python" {
		t.Fatalf("scripts/task.py language = %q, want python", got["scripts/task.py"].Language)
	}
}

func TestUpdateLatestSuccessfulRunCASSkipIsNotError(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	mock.ExpectBegin()
	expectCAS(mock, 0)
	mock.ExpectCommit()

	err := db.Transaction(func(tx *gorm.DB) error {
		return updateLatestSuccessfulRunCAS(context.Background(), tx, uuid.New(), uuid.New(), time.Now())
	})
	if err != nil {
		t.Fatalf("updateLatestSuccessfulRunCAS() error = %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestAnalyzeWithFingerprintDeferLIFOHeartbeatReleaseClose(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	var order []string
	w := newExecutorTestWorker(db, sqlDB, &mockGraphClient{})
	w.acquireProjectLockFunc = func(context.Context, *sql.Conn, uuid.UUID) error {
		return nil
	}
	w.releaseProjectLockFunc = func(context.Context, *sql.Conn, uuid.UUID) error {
		order = append(order, "release")
		return nil
	}
	w.startLockHeartbeatFunc = func(context.Context, *sql.Conn, uuid.UUID) context.CancelFunc {
		return func() { order = append(order, "hbCancel") }
	}
	w.closeProjectConnFunc = func(conn *sql.Conn) error {
		order = append(order, "close")
		return conn.Close()
	}

	expectAnalysisRunRetryCleanup(mock)
	mock.ExpectQuery(`INSERT INTO "analysis_runs"`).
		WillReturnError(errors.New("insert failed"))

	err := w.AnalyzeWithFingerprint(context.Background(), testJob())
	if err == nil {
		t.Fatal("AnalyzeWithFingerprint() error = nil, want insert error")
	}
	want := []string{"hbCancel", "release", "close"}
	if len(order) != len(want) {
		t.Fatalf("defer order = %v, want %v", order, want)
	}
	for i := range want {
		if order[i] != want[i] {
			t.Fatalf("defer order = %v, want %v", order, want)
		}
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

// Go named types may expose fields whose declarations live in the standard library.
func TestComputeFingerprintsForIRUsesGoSourceFiles(t *testing.T) {
	sourceDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(sourceDir, "form.go"), []byte("package demo\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	w := &Worker{language: "go"}
	got, err := w.computeFingerprintsForIR(context.Background(), sourceDir, &irv1.AnalysisResult{
		Language: "go",
		Nodes: []*irv1.Node{
			{Id: "file:demo/form.go", Type: irv1.NodeType_NODE_TYPE_FILE, Location: &irv1.Location{FilePath: "form.go"}},
			{Id: "field:demo.multipartRequest.Method", Type: irv1.NodeType_NODE_TYPE_FIELD, Location: &irv1.Location{FilePath: "/usr/local/go/src/net/http/request.go"}},
		},
	})
	if err != nil {
		t.Fatalf("project source fingerprint failed on external field: %v", err)
	}
	if len(got) != 1 || got["form.go"] == nil {
		t.Fatalf("fingerprints = %#v, want only form.go", got)
	}
}

func TestComputeFingerprintsForIRRejectsUnsafeGoSourceFiles(t *testing.T) {
	for _, filePath := range []string{"/usr/local/go/src/net/http/request.go", "../outside.go"} {
		t.Run(filePath, func(t *testing.T) {
			w := &Worker{language: "go"}
			_, err := w.computeFingerprintsForIR(context.Background(), t.TempDir(), &irv1.AnalysisResult{
				Language: "go",
				Nodes:    []*irv1.Node{{Type: irv1.NodeType_NODE_TYPE_FILE, Location: &irv1.Location{FilePath: filePath}}},
			})
			if err == nil {
				t.Fatal("unsafe source FILE path was accepted")
			}
		})
	}
}
