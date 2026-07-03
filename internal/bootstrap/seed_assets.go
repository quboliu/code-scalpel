package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const (
	defaultSeedAssetsDir      = "/app/seed-assets"
	seedAssetCodesetsManifest = "codesets.manifest"
)

type SeedAssetsResult struct {
	Root          string
	OwnerEmail    string
	Codesets      int
	Uploaded      int
	JobsCreated   int
	SkippedReason string
}

type seedAssetCodeset struct {
	Name        string
	Description string
	Language    string
	Path        string
}

// EnsureDemoAccountSeedAssets seeds owner-scoped demo/test assets from the
// seed-assets manifest + mounted directory convention:
//
//	seed-assets/
//	  codesets.manifest
//	  articles.manifest
//	  diagrams.manifest
//	  skills.manifest
//	  codesets/<repo-folder>/...
//	  articles/<article-folder>/...
//	  diagrams/<diagram-files>
//	  skills/...
//
// The first implemented slice is codesets: each manifest-listed direct child
// directory under codesets/ is packed into a deterministic zip and uploaded as
// one project.
func EnsureDemoAccountSeedAssets(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*SeedAssetsResult, error) {
	result := &SeedAssetsResult{}
	if !seedAssetsEnabled() {
		result.SkippedReason = "seed assets disabled"
		return result, nil
	}
	root := seedAssetsDir()
	result.Root = root

	ownerEmail := strings.TrimSpace(strings.ToLower(cfg.Email))
	result.OwnerEmail = ownerEmail
	if ownerEmail == "" {
		result.SkippedReason = "owner email is empty"
		return result, nil
	}

	items, skippedReason, err := loadSeedAssetCodesets(root)
	if err != nil {
		return nil, err
	}
	if skippedReason != "" {
		result.SkippedReason = skippedReason
		return result, nil
	}

	for _, item := range items {
		language, err := inferSeedAssetLanguage(filepath.Join(root, item.Path))
		if err != nil {
			return nil, fmt.Errorf("infer seed assets codeset %q language: %w", item.Name, err)
		}
		if language == "" {
			return nil, fmt.Errorf("infer seed assets codeset %q language: no supported source files found", item.Name)
		}
		item.Language = language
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

func loadSeedAssetCodesets(root string) ([]seedAssetCodeset, string, error) {
	items, found, err := loadSeedAssetCodesetManifest(root)
	if err != nil {
		return nil, "", err
	}
	if found {
		if len(items) == 0 {
			return nil, "seed assets codesets manifest is empty", nil
		}
		return items, "", nil
	}
	return scanSeedAssetCodesets(root)
}

func loadSeedAssetCodesetManifest(root string) ([]seedAssetCodeset, bool, error) {
	path := filepath.Join(root, seedAssetCodesetsManifest)
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, false, nil
		}
		return nil, false, fmt.Errorf("read seed assets codesets manifest %s: %w", path, err)
	}

	seen := map[string]int{}
	var items []seedAssetCodeset
	for i, raw := range strings.Split(string(data), "\n") {
		line := strings.TrimSpace(raw)
		if cut := strings.Index(line, "#"); cut >= 0 {
			line = strings.TrimSpace(line[:cut])
		}
		if line == "" {
			continue
		}
		name, err := normalizeSeedAssetCodesetName(line)
		if err != nil {
			return nil, true, fmt.Errorf("seed assets codesets manifest %s line %d: %w", path, i+1, err)
		}
		if first, ok := seen[name]; ok {
			return nil, true, fmt.Errorf("seed assets codesets manifest %s line %d duplicates %q from line %d", path, i+1, name, first)
		}
		seen[name] = i + 1
		items = append(items, seedAssetCodeset{
			Name:        name,
			Description: "Seed asset codeset: " + name,
			Path:        filepath.Join("codesets", name),
		})
	}
	return items, true, nil
}

func normalizeSeedAssetCodesetName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", errors.New("codeset name is empty")
	}
	if filepath.IsAbs(name) || strings.Contains(name, "/") || strings.Contains(name, "\\") {
		return "", fmt.Errorf("codeset name must be a direct child directory name: %q", raw)
	}
	clean := filepath.Clean(name)
	if clean != name || clean == "." || clean == ".." || strings.HasPrefix(clean, ".") {
		return "", fmt.Errorf("codeset name must be a visible direct child directory name: %q", raw)
	}
	return name, nil
}

func scanSeedAssetCodesets(root string) ([]seedAssetCodeset, string, error) {
	codesetsDir := filepath.Join(root, "codesets")
	entries, err := os.ReadDir(codesetsDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, "seed assets codesets directory not found", nil
		}
		return nil, "", fmt.Errorf("read seed assets codesets dir %s: %w", codesetsDir, err)
	}

	var items []seedAssetCodeset
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		items = append(items, seedAssetCodeset{
			Name:        entry.Name(),
			Description: "Seed asset codeset: " + entry.Name(),
			Path:        filepath.Join("codesets", entry.Name()),
		})
	}
	return items, "", nil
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

	archive, err := zipDirectoryArchiveFile(repoPath, maxSeedAssetArchiveBytes)
	if err != nil {
		return nil, fmt.Errorf("pack seed assets codeset %q: %w", item.Name, err)
	}
	defer os.Remove(archive.Path)

	sourcePath := filepath.ToSlash(filepath.Clean(item.Path))
	spec := demoCodesetSpec{
		ProjectName: strings.TrimSpace(item.Name),
		Description: strings.TrimSpace(item.Description),
		Language:    strings.ToLower(strings.TrimSpace(item.Language)),
		SourceURL:   fmt.Sprintf("seed-assets://%s?sha256=%s", sourcePath, archive.SHA256),
		SourceRef:   "sha256:" + archive.SHA256,
		ArchiveFile: sourcePath,
		LogName:     "seed-assets/" + strings.ToLower(strings.TrimSpace(item.Language)),
	}
	return ensureDemoCodesetFromArchiveFile(ctx, db, store, ownerEmail, spec, archive)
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

func inferSeedAssetLanguage(root string) (string, error) {
	score := map[string]int{}
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == root {
			return nil
		}
		name := entry.Name()
		if entry.IsDir() {
			if shouldSkipSeedArchiveDir(name) {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.Type()&os.ModeSymlink != 0 {
			return nil
		}
		ext := strings.ToLower(filepath.Ext(name))
		base := strings.ToLower(name)
		switch {
		case base == "go.mod" || ext == ".go":
			score["go"] += 5
		case base == "cargo.toml" || ext == ".rs":
			score["rust"] += 5
		case base == "pom.xml" || base == "build.gradle" || base == "build.gradle.kts" || ext == ".java":
			score["java"] += 5
		case base == "pyproject.toml" || base == "requirements.txt" || base == "setup.py" || ext == ".py":
			score["python"] += 5
		case base == "tsconfig.json" || ext == ".ts" || ext == ".tsx":
			score["typescript"] += 5
		case ext == ".cpp" || ext == ".cc" || ext == ".cxx" || ext == ".hpp" || ext == ".hh" || ext == ".hxx":
			score["cpp"] += 5
		case ext == ".c" || ext == ".h":
			score["c"] += 3
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	order := []string{"go", "typescript", "python", "java", "rust", "cpp", "c"}
	best := ""
	bestScore := 0
	for _, lang := range order {
		if score[lang] > bestScore {
			best = lang
			bestScore = score[lang]
		}
	}
	return best, nil
}
