package bootstrap

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

func TestEnsureDemoCodesetFromLocalArchiveCreatesProjectSourceAndJob(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	exampleDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(exampleDir, "archive.zip"), []byte("fake zip bytes"), 0o644); err != nil {
		t.Fatalf("write example archive: %v", err)
	}
	t.Setenv("CS_EXAMPLE_DIR", exampleDir)

	spec := demoCodesetSpec{
		ProjectName: "local sample",
		Description: "local archive sample",
		Language:    "python",
		SourceURL:   "https://example.com/repo.git",
		SourceRef:   "v1@test",
		ArchiveFile: "archive.zip",
		LogName:     "local-test",
	}

	result, err := ensureDemoCodesetFromLocalArchive(context.Background(), db, store, demoSeedConfig(), spec)
	if err != nil {
		t.Fatalf("ensureDemoCodesetFromLocalArchive returned error: %v", err)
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
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, spec.ProjectName).First(&project).Error; err != nil {
		t.Fatalf("expected local demo project: %v", err)
	}
	if project.SourceType != models.SourceTypeZipUpload {
		t.Fatalf("source type = %s, want %s", project.SourceType, models.SourceTypeZipUpload)
	}
	if project.SourceURL != spec.SourceURL {
		t.Fatalf("source url = %s, want %s", project.SourceURL, spec.SourceURL)
	}

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	if got := string(store.objects[objectKey]); got != "fake zip bytes" {
		t.Fatalf("uploaded source = %q, want fake zip bytes", got)
	}

	var job models.Job
	if err := db.Where("project_id = ? AND language = ?", project.ID, spec.Language).First(&job).Error; err != nil {
		t.Fatalf("expected local demo job: %v", err)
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
