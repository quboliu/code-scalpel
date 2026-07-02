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
	repo := filepath.Join(root, "codesets", "mini-go", "repo")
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

	manifest := `
owner_email: admin@codescalpel.local
codesets:
  - name: Mini Go Seed
    description: Small repo folder packed at bootstrap
    language: go
    path: codesets/mini-go/repo
`
	if err := os.WriteFile(filepath.Join(root, "manifest.yaml"), []byte(manifest), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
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
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, "Mini Go Seed").First(&project).Error; err != nil {
		t.Fatalf("find seeded project: %v", err)
	}
	if !strings.HasPrefix(project.SourceURL, "seed-assets://codesets/mini-go/repo?sha256=") {
		t.Fatalf("source url = %q, want seed-assets sha url", project.SourceURL)
	}

	entries := zipEntryNames(t, store.objects[s3.GenerateProjectSourcePath(project.ID.String())])
	if !entries["cmd/app/main.go"] {
		t.Fatalf("zip entries missing source file: %+v", entries)
	}
	if entries[".git/config"] {
		t.Fatalf("zip entries should not include .git/config: %+v", entries)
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
