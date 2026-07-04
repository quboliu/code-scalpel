package bootstrap

import (
	"archive/zip"
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

func TestEnsureDemoAccountSeedAssetsPacksRepoDirectory(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	root := t.TempDir()
	repo := filepath.Join(root, "codesets", "mini-go")
	if err := os.MkdirAll(filepath.Join(repo, "cmd", "app"), 0o755); err != nil {
		t.Fatalf("mkdir repo: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, "cmd", "app", "main.go"), []byte("package main\nfunc main() {}\n"), 0o644); err != nil {
		t.Fatalf("write source: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(repo, ".git"), 0o755); err != nil {
		t.Fatalf("mkdir .git: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, ".git", "config"), []byte("[core]\n"), 0o644); err != nil {
		t.Fatalf("write git config: %v", err)
	}

	t.Setenv("CS_SEED_ASSETS_DIR", root)

	result, err := EnsureDemoAccountSeedAssets(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureDemoAccountSeedAssets returned error: %v", err)
	}
	if result.SkippedReason != "" {
		t.Fatalf("unexpected skip: %s", result.SkippedReason)
	}
	if result.Codesets != 1 || result.Uploaded != 1 || result.JobsCreated != 1 {
		t.Fatalf("result = %+v, want one codeset/upload/job", result)
	}

	var project models.Project
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, "mini-go").First(&project).Error; err != nil {
		t.Fatalf("find seeded project: %v", err)
	}
	if !strings.HasPrefix(project.SourceURL, "seed-assets://codesets/mini-go?sha256=") {
		t.Fatalf("source url = %q, want seed-assets sha url", project.SourceURL)
	}
	if project.Language != "go" {
		t.Fatalf("project language = %q, want go", project.Language)
	}
	var job models.Job
	if err := db.Where("project_id = ? AND language = ?", project.ID, "go").First(&job).Error; err != nil {
		t.Fatalf("find seeded go job: %v", err)
	}
	if job.QueueLane != models.JobQueueLaneBatch {
		t.Fatalf("job queue lane = %s, want %s", job.QueueLane, models.JobQueueLaneBatch)
	}

	entries := zipEntryNames(t, store.objects[s3.GenerateProjectSourcePath(project.ID.String())])
	if !entries["cmd/app/main.go"] {
		t.Fatalf("zip entries missing source file: %+v", entries)
	}
	if entries[".git/config"] {
		t.Fatalf("zip entries should not include .git/config: %+v", entries)
	}
}

func TestInferSeedAssetLanguageSkipsRuntimeDirsAndChoosesDominantSource(t *testing.T) {
	repo := t.TempDir()
	if err := os.MkdirAll(filepath.Join(repo, "cmd"), 0o755); err != nil {
		t.Fatalf("mkdir cmd: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, "go.mod"), []byte("module example.com/app\n"), 0o644); err != nil {
		t.Fatalf("write go.mod: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, "cmd", "main.go"), []byte("package main\n"), 0o644); err != nil {
		t.Fatalf("write main.go: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(repo, "node_modules", "pkg"), 0o755); err != nil {
		t.Fatalf("mkdir node_modules: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, "node_modules", "pkg", "index.ts"), []byte("export {}\n"), 0o644); err != nil {
		t.Fatalf("write node_modules file: %v", err)
	}

	got, err := inferSeedAssetLanguage(repo)
	if err != nil {
		t.Fatalf("inferSeedAssetLanguage returned error: %v", err)
	}
	if got != "go" {
		t.Fatalf("language = %q, want go", got)
	}
}

func TestInferSeedAssetLanguageDetectsHeaderOnlyCpp(t *testing.T) {
	repo := t.TempDir()
	if err := os.WriteFile(filepath.Join(repo, "ThreadPool.h"), []byte(`#pragma once
#include <future>
#include <thread>
#include <vector>
class ThreadPool {
public:
    template<class F>
    auto enqueue(F&& f) -> std::future<int>;
};
`), 0o644); err != nil {
		t.Fatalf("write source: %v", err)
	}

	got, err := inferSeedAssetLanguage(repo)
	if err != nil {
		t.Fatalf("inferSeedAssetLanguage returned error: %v", err)
	}
	if got != "cpp" {
		t.Fatalf("language = %q, want cpp", got)
	}
}

func TestEnsureDemoAccountSeedAssetsUsesManifestWhenPresent(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	root := t.TempDir()
	listed := filepath.Join(root, "codesets", "listed-go")
	if err := os.MkdirAll(listed, 0o755); err != nil {
		t.Fatalf("mkdir listed repo: %v", err)
	}
	if err := os.WriteFile(filepath.Join(listed, "main.go"), []byte("package main\nfunc main() {}\n"), 0o644); err != nil {
		t.Fatalf("write listed source: %v", err)
	}
	unlisted := filepath.Join(root, "codesets", "unlisted-go")
	if err := os.MkdirAll(unlisted, 0o755); err != nil {
		t.Fatalf("mkdir unlisted repo: %v", err)
	}
	if err := os.WriteFile(filepath.Join(unlisted, "main.go"), []byte("package main\nfunc main() {}\n"), 0o644); err != nil {
		t.Fatalf("write unlisted source: %v", err)
	}
	if err := os.WriteFile(filepath.Join(root, seedAssetCodesetsManifest), []byte("# imported seed projects\nlisted-go\n\n"), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}

	t.Setenv("CS_SEED_ASSETS_DIR", root)

	result, err := EnsureDemoAccountSeedAssets(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureDemoAccountSeedAssets returned error: %v", err)
	}
	if result.Codesets != 1 || result.Uploaded != 1 || result.JobsCreated != 1 {
		t.Fatalf("result = %+v, want one manifest-listed codeset/upload/job", result)
	}

	var count int64
	if err := db.Model(&models.Project{}).Where("owner_id = ?", owner.ID).Count(&count).Error; err != nil {
		t.Fatalf("count projects: %v", err)
	}
	if count != 1 {
		t.Fatalf("project count = %d, want only manifest-listed project", count)
	}
	var project models.Project
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, "listed-go").First(&project).Error; err != nil {
		t.Fatalf("find listed project: %v", err)
	}
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, "unlisted-go").First(&models.Project{}).Error; err == nil {
		t.Fatalf("unlisted project was seeded")
	}
}

func TestZipDirectoryArchiveFileCreatesReadableZipAndHonorsLimit(t *testing.T) {
	repo := t.TempDir()
	if err := os.WriteFile(filepath.Join(repo, "main.go"), []byte("package main\nfunc main() {}\n"), 0o644); err != nil {
		t.Fatalf("write source: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(repo, ".git"), 0o755); err != nil {
		t.Fatalf("mkdir .git: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, ".git", "config"), []byte("[core]\n"), 0o644); err != nil {
		t.Fatalf("write git config: %v", err)
	}

	archive, err := zipDirectoryArchiveFile(repo, maxSeedAssetArchiveBytes)
	if err != nil {
		t.Fatalf("zipDirectoryArchiveFile returned error: %v", err)
	}
	defer os.Remove(archive.Path)
	if archive.Size <= 0 {
		t.Fatalf("archive size = %d, want positive", archive.Size)
	}
	if len(archive.SHA256) != 64 {
		t.Fatalf("archive sha256 = %q, want hex sha256", archive.SHA256)
	}
	if len(archive.MD5) != 32 {
		t.Fatalf("archive md5 = %q, want hex md5", archive.MD5)
	}

	data, err := os.ReadFile(archive.Path)
	if err != nil {
		t.Fatalf("read archive: %v", err)
	}
	entries := zipEntryNames(t, data)
	if !entries["main.go"] {
		t.Fatalf("zip entries missing source file: %+v", entries)
	}
	if entries[".git/config"] {
		t.Fatalf("zip entries should not include .git/config: %+v", entries)
	}

	if _, err := zipDirectoryArchiveFile(repo, 1); err == nil {
		t.Fatalf("zipDirectoryArchiveFile with tiny limit returned nil error")
	}
}

func zipEntryNames(t *testing.T, data []byte) map[string]bool {
	t.Helper()
	reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	out := make(map[string]bool, len(reader.File))
	for _, f := range reader.File {
		out[f.Name] = true
	}
	return out
}
