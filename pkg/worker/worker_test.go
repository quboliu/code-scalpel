package worker

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestExecuteJobFlagOffDispatchesLegacy(t *testing.T) {
	calledLegacy := false
	w := &Worker{
		cfg: config.WorkerConfig{IncrementalEnabled: false},
		executeJobLegacyFunc: func(context.Context, *models.Job) error {
			calledLegacy = true
			return nil
		},
	}

	if err := w.executeJob(context.Background(), testJob()); err != nil {
		t.Fatalf("executeJob() error = %v", err)
	}
	if !calledLegacy {
		t.Fatal("executeJob() did not dispatch to legacy path")
	}
}

func TestExecuteJobFlagOnDispatchesIncremental(t *testing.T) {
	db, mock, sqlDB := newMockGormNoDefaultTx(t)
	defer sqlDB.Close()

	graph := &mockGraphClient{}
	w := newExecutorTestWorker(db, sqlDB, graph)
	legacyCalled := false
	w.executeJobLegacyFunc = func(context.Context, *models.Job) error {
		legacyCalled = true
		return nil
	}

	job := testJob()
	hash := "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
	w.computeFingerprintsForIRFunc = func(context.Context, string, *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
		return map[string]*models.ProjectFileFingerprint{
			"a.go": {FilePath: "a.go", Language: "go", ContentHash: hash, SchemaVersion: currentFingerprintSchemaVersion},
		}, nil
	}

	expectAnalysisRunCreate(mock)
	mock.ExpectBegin()
	expectLoadFingerprints(mock, fingerprintRows(job.ProjectID, uuid.New(), models.ProjectFileFingerprint{
		FilePath:      "a.go",
		Language:      "go",
		ContentHash:   hash,
		SchemaVersion: currentFingerprintSchemaVersion,
	}))
	mock.ExpectExec(`UPDATE "project_file_fingerprints" SET .*last_seen_at.*updated_at.* WHERE project_id = \$3`).
		WillReturnResult(sqlmockResult(1))
	expectAnalysisRunUpdate(mock)
	expectCAS(mock, 1)
	mock.ExpectCommit()

	if err := w.executeJob(context.Background(), job); err != nil {
		t.Fatalf("executeJob() error = %v", err)
	}
	if legacyCalled {
		t.Fatal("executeJob() called legacy path with feature flag on")
	}
	if graph.writeCalls != 0 {
		t.Fatalf("WriteIRIncremental calls = %d, want 0 on skip decision", graph.writeCalls)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestExecuteJobDispatchesDeepEnrichmentBeforePrimaryAnalysis(t *testing.T) {
	calledDeep := false
	calledLegacy := false
	w := &Worker{
		cfg: config.WorkerConfig{IncrementalEnabled: true},
		executeDeepEnrichmentFunc: func(context.Context, *models.Job) error {
			calledDeep = true
			return nil
		},
		executeJobLegacyFunc: func(context.Context, *models.Job) error {
			calledLegacy = true
			return nil
		},
	}

	job := testJob()
	job.JobType = models.JobTypeCodeAnalysisDeepEnrich
	if err := w.executeJob(context.Background(), job); err != nil {
		t.Fatalf("executeJob() error = %v", err)
	}
	if !calledDeep {
		t.Fatal("executeJob() did not dispatch deep enrichment job")
	}
	if calledLegacy {
		t.Fatal("executeJob() called legacy path for deep enrichment job")
	}
}

func sqlmockResult(rowsAffected int64) driverResult {
	return driverResult{rowsAffected: rowsAffected}
}

type driverResult struct {
	rowsAffected int64
}

func (r driverResult) LastInsertId() (int64, error) {
	return 0, nil
}

func (r driverResult) RowsAffected() (int64, error) {
	return r.rowsAffected, nil
}
