package bootstrap

import (
	"context"
	"crypto/md5"
	"encoding/hex"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// setupGinExampleArchive points CS_EXAMPLE_DIR at a temp dir holding a fake
// prometheus-3.11.3.zip so EnsureGinDemoCodeset (now reading from example/)
// works under test.
func setupGinExampleArchive(t *testing.T) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "prometheus-3.11.3.zip"), []byte("fake prometheus zip bytes"), 0o644); err != nil {
		t.Fatalf("write example archive: %v", err)
	}
	t.Setenv("CS_EXAMPLE_DIR", dir)
}

type fakeGinDemoStore struct {
	objects map[string][]byte
}

func newFakeGinDemoStore() *fakeGinDemoStore {
	return &fakeGinDemoStore{objects: map[string][]byte{}}
}

func (s *fakeGinDemoStore) ObjectExists(_ context.Context, objectKey string) (bool, error) {
	_, ok := s.objects[objectKey]
	return ok, nil
}

func (s *fakeGinDemoStore) StatObject(_ context.Context, objectKey string) (*s3.ObjectInfo, error) {
	obj, ok := s.objects[objectKey]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	sum := md5.Sum(obj)
	return &s3.ObjectInfo{
		ETag:         hex.EncodeToString(sum[:]),
		Size:         int64(len(obj)),
		LastModified: time.Now().UTC(),
	}, nil
}

func (s *fakeGinDemoStore) Upload(_ context.Context, objectKey string, reader io.Reader, _ int64, _ string) error {
	b, err := io.ReadAll(reader)
	if err != nil {
		return err
	}
	s.objects[objectKey] = b
	return nil
}

func TestEnsureGinDemoCodesetCreatesProjectSourceAndJob(t *testing.T) {
	setupGinExampleArchive(t)
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	result, err := EnsureGinDemoCodeset(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureGinDemoCodeset returned error: %v", err)
	}
	if !result.ProjectCreated {
		t.Fatalf("expected project to be created")
	}
	if !result.SourceUploaded {
		t.Fatalf("expected source zip to be uploaded")
	}
	if !result.JobCreated {
		t.Fatalf("expected analysis job to be created")
	}

	var project models.Project
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, GinDemoProjectName).First(&project).Error; err != nil {
		t.Fatalf("expected gin demo project: %v", err)
	}
	if project.SourceType != models.SourceTypeZipUpload {
		t.Fatalf("source type = %s, want %s", project.SourceType, models.SourceTypeZipUpload)
	}

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	if _, ok := store.objects[objectKey]; !ok {
		t.Fatalf("expected uploaded object at %s", objectKey)
	}

	var job models.Job
	if err := db.Where("project_id = ? AND language = ?", project.ID, "go").First(&job).Error; err != nil {
		t.Fatalf("expected gin demo job: %v", err)
	}
	if job.Status != models.JobStatusPending {
		t.Fatalf("job status = %s, want %s", job.Status, models.JobStatusPending)
	}
	if job.QueueLane != models.JobQueueLaneBatch {
		t.Fatalf("job queue lane = %s, want %s", job.QueueLane, models.JobQueueLaneBatch)
	}
	if job.CommitHash == "" {
		t.Fatalf("expected source fingerprint in commit hash")
	}
}

func TestEnsureGinDemoCodesetIsIdempotentWithActiveJob(t *testing.T) {
	setupGinExampleArchive(t)
	db := newGinDemoTestDB(t)
	seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	if _, err := EnsureGinDemoCodeset(context.Background(), db, store, demoSeedConfig()); err != nil {
		t.Fatalf("first seed returned error: %v", err)
	}
	result, err := EnsureGinDemoCodeset(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("second seed returned error: %v", err)
	}
	if result.ProjectCreated {
		t.Fatalf("did not expect duplicate project")
	}
	if result.SourceUploaded {
		t.Fatalf("did not expect duplicate source upload")
	}
	if result.JobCreated {
		t.Fatalf("did not expect duplicate active job")
	}

	var projectCount int64
	if err := db.Model(&models.Project{}).Where("name = ?", GinDemoProjectName).Count(&projectCount).Error; err != nil {
		t.Fatalf("count projects: %v", err)
	}
	if projectCount != 1 {
		t.Fatalf("project count = %d, want 1", projectCount)
	}

	var jobCount int64
	if err := db.Model(&models.Job{}).Count(&jobCount).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if jobCount != 1 {
		t.Fatalf("job count = %d, want 1", jobCount)
	}
}

func TestEnsureGinDemoCodesetDoesNotRequeueSuccessfulSameSource(t *testing.T) {
	setupGinExampleArchive(t)
	db := newGinDemoTestDB(t)
	seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	if _, err := EnsureGinDemoCodeset(context.Background(), db, store, demoSeedConfig()); err != nil {
		t.Fatalf("seed returned error: %v", err)
	}

	now := time.Now().UTC()
	if err := db.Model(&models.Job{}).Where("1 = 1").Updates(map[string]any{
		"status":       models.JobStatusSuccess,
		"completed_at": &now,
	}).Error; err != nil {
		t.Fatalf("mark job successful: %v", err)
	}

	result, err := EnsureGinDemoCodeset(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("second seed returned error: %v", err)
	}
	if result.JobCreated {
		t.Fatalf("did not expect a new job when same source already succeeded")
	}

	var jobCount int64
	if err := db.Model(&models.Job{}).Count(&jobCount).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if jobCount != 1 {
		t.Fatalf("job count = %d, want 1", jobCount)
	}
}

func newGinDemoTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE users (
			id uuid PRIMARY KEY,
			email text NOT NULL,
			password_hash text NOT NULL,
			display_name text NOT NULL,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE projects (
			id uuid PRIMARY KEY,
			owner_id uuid NOT NULL,
			name text NOT NULL,
			description text,
			visibility text NOT NULL,
			source_type text NOT NULL,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE jobs (
			id uuid PRIMARY KEY,
			project_id uuid NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL,
			queue_lane text NOT NULL DEFAULT 'interactive',
			available_at datetime,
			max_attempts integer NOT NULL DEFAULT 0,
			error_class text NOT NULL DEFAULT 'unknown',
			worker_id text,
			language text NOT NULL,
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
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test table: %v", err)
		}
	}
	return db
}

func seedGinDemoUser(t *testing.T, db *gorm.DB) models.User {
	t.Helper()
	user := models.User{
		ID:           uuid.New(),
		Email:        "admin@codescalpel.local",
		PasswordHash: "test",
		DisplayName:  "Admin",
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatalf("seed demo user: %v", err)
	}
	return user
}

func demoSeedConfig() config.DemoUserConfig {
	return config.DemoUserConfig{
		Enabled:     true,
		Email:       "admin@codescalpel.local",
		Password:    "Admin123456!",
		DisplayName: "Platform Admin",
	}
}
