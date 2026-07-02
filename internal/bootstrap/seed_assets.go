package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const defaultSeedAssetsDir = "/app/seed-assets/demo-account"

type SeedAssetsResult struct {
	Root          string
	OwnerEmail    string
	Codesets      int
	Uploaded      int
	JobsCreated   int
	SkippedReason string
}

type seedAssetsManifest struct {
	OwnerEmail     string                   `yaml:"owner_email"`
	Codesets       []seedAssetCodeset       `yaml:"codesets"`
	DocCollections []seedAssetDocCollection `yaml:"doc_collections"`
	DiagramSets    []seedAssetDiagramSet    `yaml:"diagram_sets"`
}

type seedAssetCodeset struct {
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
	Language    string `yaml:"language"`
	Path        string `yaml:"path"`
	SourceURL   string `yaml:"source_url"`
	SourceRef   string `yaml:"source_ref"`
	Disabled    bool   `yaml:"disabled"`
}

type seedAssetDocCollection struct {
	Name     string `yaml:"name"`
	Disabled bool   `yaml:"disabled"`
}

type seedAssetDiagramSet struct {
	Name     string `yaml:"name"`
	Disabled bool   `yaml:"disabled"`
}

// EnsureDemoAccountSeedAssets seeds owner-scoped demo/test assets described by
// seed-assets/demo-account/manifest.yaml. It is intentionally manifest-driven:
// files sitting in the directory are ignored until listed, so scratch material
// never leaks into a user's account accidentally.
func EnsureDemoAccountSeedAssets(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*SeedAssetsResult, error) {
	result := &SeedAssetsResult{}
	if !seedAssetsEnabled() {
		result.SkippedReason = "seed assets disabled"
		return result, nil
	}
	root := seedAssetsDir()
	result.Root = root

	manifestPath, err := findSeedAssetsManifest(root)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			result.SkippedReason = "seed assets manifest not found"
			return result, nil
		}
		return nil, err
	}

	manifest, err := readSeedAssetsManifest(manifestPath)
	if err != nil {
		return nil, err
	}
	ownerEmail := strings.TrimSpace(strings.ToLower(manifest.OwnerEmail))
	if ownerEmail == "" {
		ownerEmail = strings.TrimSpace(strings.ToLower(cfg.Email))
	}
	result.OwnerEmail = ownerEmail
	if ownerEmail == "" {
		result.SkippedReason = "owner email is empty"
		return result, nil
	}
	if len(manifest.DocCollections) > 0 || len(manifest.DiagramSets) > 0 {
		slog.Info("Seed assets manifest includes doc_collections/diagram_sets sections; codeset seeding is active, document/diagram file import will be added in a later slice",
			"doc_collections", len(manifest.DocCollections), "diagram_sets", len(manifest.DiagramSets))
	}

	for _, item := range manifest.Codesets {
		if item.Disabled {
			continue
		}
		seeded, err := ensureSeedAssetCodeset(ctx, db, store, ownerEmail, root, item)
		if err != nil {
			return nil, err
		}
		result.Codesets++
		if seeded.SourceUploaded {
			result.Uploaded++
		}
		if seeded.JobCreated {
			result.JobsCreated++
		}
	}
	return result, nil
}

func seedAssetsEnabled() bool {
	raw := strings.ToLower(strings.TrimSpace(os.Getenv("CS_SEED_ASSETS_ENABLED")))
	return raw != "0" && raw != "false" && raw != "off" && raw != "no"
}

func seedAssetsDir() string {
	if dir := strings.TrimSpace(os.Getenv("CS_SEED_ASSETS_DIR")); dir != "" {
		return dir
	}
	return defaultSeedAssetsDir
}

func findSeedAssetsManifest(root string) (string, error) {
	for _, name := range []string{"manifest.yaml", "manifest.yml"} {
		path := filepath.Join(root, name)
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			return path, nil
		}
	}
	return "", os.ErrNotExist
}

func readSeedAssetsManifest(path string) (*seedAssetsManifest, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read seed assets manifest %s: %w", path, err)
	}
	var manifest seedAssetsManifest
	if err := yaml.Unmarshal(raw, &manifest); err != nil {
		return nil, fmt.Errorf("parse seed assets manifest %s: %w", path, err)
	}
	return &manifest, nil
}

func ensureSeedAssetCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, ownerEmail, root string, item seedAssetCodeset) (*DemoCodesetSeedResult, error) {
	if strings.TrimSpace(item.Name) == "" {
		return nil, errors.New("seed assets codeset name is empty")
	}
	if strings.TrimSpace(item.Language) == "" {
		return nil, fmt.Errorf("seed assets codeset %q language is empty", item.Name)
	}
	if strings.TrimSpace(item.Path) == "" {
		return nil, fmt.Errorf("seed assets codeset %q path is empty", item.Name)
	}

	repoPath, err := seedAssetChildPath(root, item.Path)
	if err != nil {
		return nil, fmt.Errorf("seed assets codeset %q path: %w", item.Name, err)
	}
	info, err := os.Stat(repoPath)
	if err != nil {
		return nil, fmt.Errorf("stat seed assets codeset %q repo path %s: %w", item.Name, repoPath, err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("seed assets codeset %q path %s is not a directory", item.Name, repoPath)
	}

	archive, sha, err := zipDirectoryArchive(repoPath)
	if err != nil {
		return nil, fmt.Errorf("pack seed assets codeset %q: %w", item.Name, err)
	}

	sourceURL := strings.TrimSpace(item.SourceURL)
	if sourceURL == "" {
		sourceURL = fmt.Sprintf("seed-assets://%s?sha256=%s", filepath.ToSlash(filepath.Clean(item.Path)), sha)
	}
	sourceRef := strings.TrimSpace(item.SourceRef)
	if sourceRef == "" {
		sourceRef = "sha256:" + sha
	}

	spec := demoCodesetSpec{
		ProjectName: strings.TrimSpace(item.Name),
		Description: strings.TrimSpace(item.Description),
		Language:    strings.ToLower(strings.TrimSpace(item.Language)),
		SourceURL:   sourceURL,
		SourceRef:   sourceRef,
		ArchiveFile: filepath.ToSlash(filepath.Clean(item.Path)),
		LogName:     "seed-assets/" + strings.ToLower(strings.TrimSpace(item.Language)),
	}
	return ensureDemoCodesetFromArchiveBytes(ctx, db, store, ownerEmail, spec, archive)
}

func seedAssetChildPath(root, child string) (string, error) {
	rootAbs, err := filepath.Abs(filepath.Clean(root))
	if err != nil {
		return "", err
	}
	child = filepath.Clean(strings.TrimSpace(child))
	if child == "." || filepath.IsAbs(child) {
		return "", fmt.Errorf("path must be relative: %s", child)
	}
	fullAbs, err := filepath.Abs(filepath.Join(rootAbs, child))
	if err != nil {
		return "", err
	}
	rel, err := filepath.Rel(rootAbs, fullAbs)
	if err != nil {
		return "", err
	}
	if rel == "." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) || rel == ".." {
		return "", fmt.Errorf("path escapes seed assets root: %s", child)
	}
	return fullAbs, nil
}
