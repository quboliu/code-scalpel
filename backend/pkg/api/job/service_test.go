package job

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeSourceArchive struct {
	fingerprint string
	err         error
	calls       int
}

func (f *fakeSourceArchive) CurrentFingerprint(context.Context, uuid.UUID) (string, error) {
	f.calls++
	return f.fingerprint, f.err
}

func TestCreateZipUploadJobStoresCurrentSourceFingerprint(t *testing.T) {
	db := newJobServiceTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertJobServiceProject(t, db, projectID, ownerID, models.SourceTypeZipUpload)
	source := &fakeSourceArchive{fingerprint: "etag-1:42"}
	svc := NewService(NewGormRepository(db), source)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go"})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if source.calls != 1 {
		t.Fatalf("source archive calls = %d, want 1", source.calls)
	}
	if job.CommitHash != "etag-1:42" {
		t.Fatalf("job.CommitHash = %q, want source fingerprint", job.CommitHash)
	}
	if job.Status != models.JobStatusPending {
		t.Fatalf("job.Status = %q, want pending", job.Status)
	}
	if job.QueueLane != models.JobQueueLaneInteractive {
		t.Fatalf("job.QueueLane = %q, want interactive", job.QueueLane)
	}

	var persisted models.Job
	if err := db.First(&persisted, "id = ?", job.ID.String()).Error; err != nil {
		t.Fatalf("load persisted job: %v", err)
	}
	if persisted.CommitHash != "etag-1:42" {
		t.Fatalf("persisted CommitHash = %q, want source fingerprint", persisted.CommitHash)
	}
	if persisted.QueueLane != models.JobQueueLaneInteractive {
		t.Fatalf("persisted QueueLane = %q, want interactive", persisted.QueueLane)
	}
}

func TestCreateRejectsUnchangedSourceArchive(t *testing.T) {
	db := newJobServiceTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertJobServiceProject(t, db, projectID, ownerID, models.SourceTypeZipUpload)
	lastSuccessfulID := insertJobServiceJob(t, db, projectID, models.JobStatusSuccess, "go", "etag-1:42")
	source := &fakeSourceArchive{fingerprint: "etag-1:42"}
	svc := NewService(NewGormRepository(db), source)

	_, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go"})
	var unchanged *SourceUnchangedError
	if !errors.As(err, &unchanged) {
		t.Fatalf("Create error = %v, want SourceUnchangedError", err)
	}
	if unchanged.CurrentSourceID != "etag-1:42" {
		t.Fatalf("CurrentSourceID = %q, want etag-1:42", unchanged.CurrentSourceID)
	}
	if unchanged.LastSuccessful == nil || unchanged.LastSuccessful.ID != lastSuccessfulID {
		t.Fatalf("LastSuccessful = %#v, want job %s", unchanged.LastSuccessful, lastSuccessfulID)
	}
	if count := countJobServiceJobs(t, db, projectID); count != 1 {
		t.Fatalf("job count = %d, want no new job", count)
	}
}

func TestCreateForceAllowsUnchangedSourceArchive(t *testing.T) {
	db := newJobServiceTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertJobServiceProject(t, db, projectID, ownerID, models.SourceTypeZipUpload)
	insertJobServiceJob(t, db, projectID, models.JobStatusSuccess, "go", "etag-1:42")
	source := &fakeSourceArchive{fingerprint: "etag-1:42"}
	svc := NewService(NewGormRepository(db), source)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "go", Force: true})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if job.CommitHash != "etag-1:42" {
		t.Fatalf("job.CommitHash = %q, want source fingerprint", job.CommitHash)
	}
	if count := countJobServiceJobs(t, db, projectID); count != 2 {
		t.Fatalf("job count = %d, want prior success plus forced job", count)
	}
}

func TestCreateIgnoresActiveDeepEnrichmentJobConflict(t *testing.T) {
	db := newJobServiceTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertJobServiceProject(t, db, projectID, ownerID, models.SourceTypeGitURL)
	insertJobServiceTypedJob(t, db, projectID, models.JobStatusProcessing, models.JobTypeCodeAnalysisDeepEnrich, "rust", "")
	svc := NewService(NewGormRepository(db), nil)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "rust"})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if job.JobType != models.JobTypeCodeAnalysis {
		t.Fatalf("job type = %s, want %s", job.JobType, models.JobTypeCodeAnalysis)
	}
	if count := countJobServiceJobs(t, db, projectID); count != 2 {
		t.Fatalf("job count = %d, want deep job plus new baseline", count)
	}
}

func TestCreateSourceUnchangedIgnoresDeepEnrichmentSuccess(t *testing.T) {
	db := newJobServiceTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertJobServiceProject(t, db, projectID, ownerID, models.SourceTypeZipUpload)
	insertJobServiceTypedJob(t, db, projectID, models.JobStatusSuccess, models.JobTypeCodeAnalysisDeepEnrich, "python", "etag-1:42")
	source := &fakeSourceArchive{fingerprint: "etag-1:42"}
	svc := NewService(NewGormRepository(db), source)

	job, err := svc.Create(projectID, ownerID, CreateJobRequest{Language: "python"})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if job.CommitHash != "etag-1:42" {
		t.Fatalf("job.CommitHash = %q, want source fingerprint", job.CommitHash)
	}
}

func newJobServiceTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	db.Callback().Create().Before("gorm:create").Register("job_service_generate_uuid", func(tx *gorm.DB) {
		if job, ok := tx.Statement.Dest.(*models.Job); ok && job.ID == uuid.Nil {
			job.ID = uuid.New()
			tx.Statement.SetColumn("ID", job.ID)
		}
	})
	mustExecJobService(t, db, `CREATE TABLE projects (
		id text primary key,
		owner_id text not null,
		name text not null,
		description text,
		visibility text not null default 'private',
		source_type text not null,
		source_url text,
		language text,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`)
	mustExecJobService(t, db, `CREATE TABLE jobs (
		id text primary key,
		project_id text not null,
		status text not null,
		job_type text not null,
		priority integer,
		queue_lane text not null default 'interactive',
		available_at datetime,
		max_attempts integer not null default 0,
		error_class text not null default 'unknown',
		worker_id text,
		language text not null,
		commit_hash text,
		analyzer_version text,
		progress integer,
		options text,
		error_message text,
		attempts integer,
		locked_at datetime,
		started_at datetime,
		completed_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	return db
}

func insertJobServiceProject(t *testing.T, db *gorm.DB, projectID, ownerID uuid.UUID, sourceType models.SourceType) {
	t.Helper()
	now := time.Now().UTC()
	mustExecJobService(t, db,
		`INSERT INTO projects (id, owner_id, name, visibility, source_type, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		projectID.String(), ownerID.String(), "job-test", string(models.VisibilityPrivate), string(sourceType), now, now)
}

func insertJobServiceJob(t *testing.T, db *gorm.DB, projectID uuid.UUID, status models.JobStatus, language, commitHash string) uuid.UUID {
	return insertJobServiceTypedJob(t, db, projectID, status, models.JobTypeCodeAnalysis, language, commitHash)
}

func insertJobServiceTypedJob(t *testing.T, db *gorm.DB, projectID uuid.UUID, status models.JobStatus, jobType models.JobType, language, commitHash string) uuid.UUID {
	t.Helper()
	now := time.Now().UTC()
	jobID := uuid.New()
	completedAt := now
	mustExecJobService(t, db,
		`INSERT INTO jobs (id, project_id, status, job_type, priority, language, commit_hash, completed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		jobID.String(), projectID.String(), string(status), string(jobType), models.PriorityDefault, language, commitHash, completedAt, now, now)
	return jobID
}

func countJobServiceJobs(t *testing.T, db *gorm.DB, projectID uuid.UUID) int {
	t.Helper()
	var count int64
	if err := db.Model(&models.Job{}).Where("project_id = ?", projectID).Count(&count).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	return int(count)
}

func mustExecJobService(t *testing.T, db *gorm.DB, stmt string, args ...any) {
	t.Helper()
	if err := db.Exec(stmt, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", stmt, err)
	}
}
