package bootstrap

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

func TestEnsureDemoCodesetFromRemoteArchiveCreatesProjectSourceAndJob(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/zip")
		_, _ = w.Write([]byte("fake zip bytes"))
	}))
	defer server.Close()

	spec := demoCodesetSpec{
		ProjectName: "remote sample",
		Description: "remote archive sample",
		Language:    "python",
		SourceURL:   "https://example.com/repo.git",
		SourceRef:   "v1@test",
		ArchiveURL:  server.URL + "/archive.zip",
		LogName:     "remote-test",
	}

	result, err := ensureDemoCodesetFromRemoteArchive(context.Background(), db, store, demoSeedConfig(), spec)
	if err != nil {
		t.Fatalf("ensureDemoCodesetFromRemoteArchive returned error: %v", err)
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
		t.Fatalf("expected remote demo project: %v", err)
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
		t.Fatalf("expected remote demo job: %v", err)
	}
	if job.Status != models.JobStatusPending {
		t.Fatalf("job status = %s, want %s", job.Status, models.JobStatusPending)
	}
	if job.CommitHash == "" {
		t.Fatalf("expected source fingerprint in commit hash")
	}
}
