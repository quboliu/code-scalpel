package bootstrap

import (
	"archive/zip"
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/google/uuid"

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

func TestEnsureDemoAccountSeedAssetsImportsArticlesAndDiagramsAsDemoPrivateAssets(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	store := newFakeGinDemoStore()

	root := t.TempDir()
	articleDir := filepath.Join(root, "articles", "architecture-note")
	if err := os.MkdirAll(articleDir, 0o755); err != nil {
		t.Fatalf("mkdir article: %v", err)
	}
	if err := os.WriteFile(filepath.Join(articleDir, "article.md"), []byte("# Architecture Note\n\nBody"), 0o644); err != nil {
		t.Fatalf("write article: %v", err)
	}
	if err := os.WriteFile(filepath.Join(articleDir, "framework.md"), []byte("# Framework"), 0o644); err != nil {
		t.Fatalf("write framework: %v", err)
	}
	if err := os.WriteFile(filepath.Join(root, seedAssetArticlesManifest), []byte("architecture-note\n"), 0o644); err != nil {
		t.Fatalf("write article manifest: %v", err)
	}

	diagramsDir := filepath.Join(root, "diagrams")
	if err := os.MkdirAll(diagramsDir, 0o755); err != nil {
		t.Fatalf("mkdir diagrams: %v", err)
	}
	if err := os.WriteFile(filepath.Join(diagramsDir, "flow.mmd"), []byte("flowchart TD\n  A --> B\n"), 0o644); err != nil {
		t.Fatalf("write diagram: %v", err)
	}
	if err := os.WriteFile(filepath.Join(root, seedAssetDiagramsManifest), []byte("flow.mmd\n"), 0o644); err != nil {
		t.Fatalf("write diagram manifest: %v", err)
	}

	t.Setenv("CS_SEED_ASSETS_DIR", root)

	result, err := EnsureDemoAccountSeedAssets(context.Background(), db, store, demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureDemoAccountSeedAssets returned error: %v", err)
	}
	if result.Articles != 1 || result.Diagrams != 1 {
		t.Fatalf("result = %+v, want one article and one diagram", result)
	}

	var doc models.Document
	if err := db.Where("owner_id = ? AND title = ?", owner.ID, "Architecture Note").First(&doc).Error; err != nil {
		t.Fatalf("find seeded article: %v", err)
	}
	if doc.Visibility != models.DocumentVisibilityPrivate {
		t.Fatalf("article visibility = %q, want private", doc.Visibility)
	}
	if !strings.Contains(doc.Framework, "Framework") {
		t.Fatalf("article framework was not imported: %q", doc.Framework)
	}

	var diagram models.DiagramSet
	if err := db.Where("owner_id = ? AND name = ?", owner.ID, "flow (mermaid)").First(&diagram).Error; err != nil {
		t.Fatalf("find seeded diagram: %v", err)
	}
	if diagram.Visibility != models.VisibilityPrivate {
		t.Fatalf("diagram visibility = %q, want private", diagram.Visibility)
	}
	if diagram.SourceKind != models.DiagramSourceUser {
		t.Fatalf("diagram source_kind = %q, want user", diagram.SourceKind)
	}
	if diagram.Engine != "mermaid" {
		t.Fatalf("diagram engine = %q, want mermaid", diagram.Engine)
	}
	var version models.DiagramSetVersion
	if err := db.Where("diagram_set_id = ? AND version_no = ?", diagram.ID, 1).First(&version).Error; err != nil {
		t.Fatalf("find seeded diagram version: %v", err)
	}
	if version.TemplateBody != diagram.Source {
		t.Fatalf("version template body does not match diagram source")
	}
}

func TestEnsureDemoAccountArticleAndDiagramSeedAssetsDoesNotTouchCodesets(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)

	root := t.TempDir()
	repo := filepath.Join(root, "codesets", "should-not-import")
	if err := os.MkdirAll(repo, 0o755); err != nil {
		t.Fatalf("mkdir repo: %v", err)
	}
	if err := os.WriteFile(filepath.Join(repo, "main.go"), []byte("package main\n"), 0o644); err != nil {
		t.Fatalf("write repo source: %v", err)
	}

	articleDir := filepath.Join(root, "articles", "note")
	if err := os.MkdirAll(articleDir, 0o755); err != nil {
		t.Fatalf("mkdir article: %v", err)
	}
	if err := os.WriteFile(filepath.Join(articleDir, "article.md"), []byte("# Note\n\nBody"), 0o644); err != nil {
		t.Fatalf("write article: %v", err)
	}

	diagramsDir := filepath.Join(root, "diagrams")
	if err := os.MkdirAll(diagramsDir, 0o755); err != nil {
		t.Fatalf("mkdir diagrams: %v", err)
	}
	if err := os.WriteFile(filepath.Join(diagramsDir, "flow.mmd"), []byte("flowchart TD\n  A --> B\n"), 0o644); err != nil {
		t.Fatalf("write diagram: %v", err)
	}

	t.Setenv("CS_SEED_ASSETS_DIR", root)

	result, err := EnsureDemoAccountArticleAndDiagramSeedAssets(context.Background(), db, demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureDemoAccountArticleAndDiagramSeedAssets returned error: %v", err)
	}
	if result.Codesets != 0 || result.Uploaded != 0 || result.JobsCreated != 0 {
		t.Fatalf("result = %+v, want no codeset/upload/job changes", result)
	}
	if result.Articles != 1 || result.Diagrams != 1 {
		t.Fatalf("result = %+v, want one article and one diagram", result)
	}

	var projects int64
	if err := db.Model(&models.Project{}).Where("owner_id = ?", owner.ID).Count(&projects).Error; err != nil {
		t.Fatalf("count projects: %v", err)
	}
	if projects != 0 {
		t.Fatalf("project count = %d, want 0", projects)
	}
	var jobs int64
	if err := db.Model(&models.Job{}).Count(&jobs).Error; err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	if jobs != 0 {
		t.Fatalf("job count = %d, want 0", jobs)
	}
}

func TestEnsureDemoAccountSeedAssetsRehomesLegacyBuiltinDiagramsToDemoUser(t *testing.T) {
	db := newGinDemoTestDB(t)
	owner := seedGinDemoUser(t, db)
	legacyOwnerID := uuid.New()
	diagram := models.DiagramSet{
		ID:              uuid.New(),
		Name:            "legacy builtin",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		Author:          "system",
		SourceKind:      models.DiagramSourceBuiltin,
		Visibility:      models.VisibilityPublic,
		Status:          "active",
		OwnerID:         legacyOwnerID,
		LatestVersionNo: 1,
	}
	if err := db.Create(&diagram).Error; err != nil {
		t.Fatalf("seed legacy diagram: %v", err)
	}

	root := t.TempDir()
	t.Setenv("CS_SEED_ASSETS_DIR", root)

	result, err := EnsureDemoAccountSeedAssets(context.Background(), db, newFakeGinDemoStore(), demoSeedConfig())
	if err != nil {
		t.Fatalf("EnsureDemoAccountSeedAssets returned error: %v", err)
	}
	if result.LegacyDiagramsRehomed != 1 {
		t.Fatalf("legacy rehomed = %d, want 1", result.LegacyDiagramsRehomed)
	}

	var got models.DiagramSet
	if err := db.First(&got, "id = ?", diagram.ID).Error; err != nil {
		t.Fatalf("find legacy diagram: %v", err)
	}
	if got.OwnerID != owner.ID {
		t.Fatalf("owner_id = %s, want demo owner %s", got.OwnerID, owner.ID)
	}
	if got.Visibility != models.VisibilityPrivate {
		t.Fatalf("visibility = %q, want private", got.Visibility)
	}
	if got.SourceKind != models.DiagramSourceUser {
		t.Fatalf("source_kind = %q, want user", got.SourceKind)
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
