package bootstrap

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/inventory"
)

const (
	defaultSeedAssetsDir      = "/app/seed-assets"
	seedAssetCodesetsManifest = "codesets.manifest"
	seedAssetArticlesManifest = "articles.manifest"
	seedAssetDiagramsManifest = "diagrams.manifest"
)

type SeedAssetsResult struct {
	Root                  string
	OwnerEmail            string
	Codesets              int
	Articles              int
	Diagrams              int
	Uploaded              int
	JobsCreated           int
	LegacyDiagramsRehomed int64
	SkippedReason         string
}

type SeedAssetOptions struct {
	Codesets                    bool
	Articles                    bool
	Diagrams                    bool
	RehomeLegacyBuiltinDiagrams bool
}

type seedAssetCodeset struct {
	Name        string
	Description string
	Language    string
	Path        string
}

type seedAssetArticle struct {
	Name string
	Path string
}

type seedAssetDiagram struct {
	Name   string
	Engine string
	Path   string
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
// Every imported row belongs to the configured demo/test account. New user
// accounts are deliberately not seeded.
func EnsureDemoAccountSeedAssets(ctx context.Context, db *gorm.DB, store seedObjectStore, cfg config.DemoUserConfig) (*SeedAssetsResult, error) {
	return EnsureDemoAccountSeedAssetsWithOptions(ctx, db, store, cfg, SeedAssetOptions{
		Codesets:                    true,
		Articles:                    true,
		Diagrams:                    true,
		RehomeLegacyBuiltinDiagrams: true,
	})
}

func EnsureDemoAccountArticleAndDiagramSeedAssets(ctx context.Context, db *gorm.DB, cfg config.DemoUserConfig) (*SeedAssetsResult, error) {
	return EnsureDemoAccountSeedAssetsWithOptions(ctx, db, nil, cfg, SeedAssetOptions{
		Articles:                    true,
		Diagrams:                    true,
		RehomeLegacyBuiltinDiagrams: true,
	})
}

func EnsureDemoAccountSeedAssetsWithOptions(ctx context.Context, db *gorm.DB, store seedObjectStore, cfg config.DemoUserConfig, opts SeedAssetOptions) (*SeedAssetsResult, error) {
	result := &SeedAssetsResult{}
	if !cfg.Enabled {
		result.SkippedReason = "demo user disabled"
		return result, nil
	}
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

	owner, found, err := loadSeedAssetOwner(db, ownerEmail)
	if err != nil {
		return nil, err
	}
	if !found {
		result.SkippedReason = "demo user not found"
		return result, nil
	}

	var rehomed int64
	if opts.RehomeLegacyBuiltinDiagrams {
		rehomed, err = rehomeLegacyBuiltinDiagramsToDemoUser(db, owner.ID)
		if err != nil {
			return nil, err
		}
		result.LegacyDiagramsRehomed = rehomed
	}

	var codesets []seedAssetCodeset
	if opts.Codesets {
		codesets, err = loadSeedAssetCodesets(root)
		if err != nil {
			return nil, err
		}
	}
	var articles []seedAssetArticle
	if opts.Articles {
		articles, err = loadSeedAssetArticles(root)
		if err != nil {
			return nil, err
		}
	}
	var diagrams []seedAssetDiagram
	if opts.Diagrams {
		diagrams, err = loadSeedAssetDiagrams(root)
		if err != nil {
			return nil, err
		}
	}
	if !opts.Codesets && !opts.Articles && !opts.Diagrams && !opts.RehomeLegacyBuiltinDiagrams {
		result.SkippedReason = "no seed asset kinds enabled"
		return result, nil
	}
	if len(codesets) == 0 && len(articles) == 0 && len(diagrams) == 0 && rehomed == 0 {
		result.SkippedReason = "no seed assets found"
		return result, nil
	}

	for _, item := range codesets {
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
	for _, item := range articles {
		if err := ensureSeedAssetArticle(db, owner.ID, root, item); err != nil {
			return nil, err
		}
		result.Articles++
	}
	for _, item := range diagrams {
		if err := ensureSeedAssetDiagram(db, owner.ID, root, item); err != nil {
			return nil, err
		}
		result.Diagrams++
	}
	return result, nil
}

func loadSeedAssetOwner(db *gorm.DB, ownerEmail string) (models.User, bool, error) {
	var owner models.User
	err := db.Where("email = ?", ownerEmail).First(&owner).Error
	if err == nil {
		return owner, true, nil
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return models.User{}, false, nil
	}
	return models.User{}, false, err
}

func rehomeLegacyBuiltinDiagramsToDemoUser(db *gorm.DB, ownerID uuid.UUID) (int64, error) {
	result := db.Model(&models.DiagramSet{}).
		Where("source_kind = ?", models.DiagramSourceBuiltin).
		Updates(map[string]any{
			"owner_id":    ownerID,
			"visibility":  models.VisibilityPrivate,
			"source_kind": models.DiagramSourceUser,
			"author":      "seed-assets",
		})
	if result.Error != nil {
		return 0, fmt.Errorf("rehome legacy builtin diagrams to demo user: %w", result.Error)
	}
	return result.RowsAffected, nil
}

func loadSeedAssetCodesets(root string) ([]seedAssetCodeset, error) {
	items, found, err := loadSeedAssetCodesetManifest(root)
	if err != nil {
		return nil, err
	}
	if found {
		return items, nil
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
	return normalizeSeedAssetChildName("codeset", raw)
}

func scanSeedAssetCodesets(root string) ([]seedAssetCodeset, error) {
	codesetsDir := filepath.Join(root, "codesets")
	entries, err := os.ReadDir(codesetsDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("read seed assets codesets dir %s: %w", codesetsDir, err)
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
	return items, nil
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

func loadSeedAssetArticles(root string) ([]seedAssetArticle, error) {
	names, found, err := loadSeedAssetNameManifest(root, seedAssetArticlesManifest, "articles", normalizeSeedAssetArticleName)
	if err != nil {
		return nil, err
	}
	if !found {
		return scanSeedAssetArticles(root)
	}
	items := make([]seedAssetArticle, 0, len(names))
	for _, name := range names {
		items = append(items, seedAssetArticle{Name: name, Path: filepath.Join("articles", name)})
	}
	return items, nil
}

func scanSeedAssetArticles(root string) ([]seedAssetArticle, error) {
	articlesDir := filepath.Join(root, "articles")
	entries, err := os.ReadDir(articlesDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("read seed assets articles dir %s: %w", articlesDir, err)
	}
	var items []seedAssetArticle
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		items = append(items, seedAssetArticle{Name: entry.Name(), Path: filepath.Join("articles", entry.Name())})
	}
	return items, nil
}

func normalizeSeedAssetArticleName(raw string) (string, error) {
	return normalizeSeedAssetChildName("article", raw)
}

func loadSeedAssetDiagrams(root string) ([]seedAssetDiagram, error) {
	names, found, err := loadSeedAssetNameManifest(root, seedAssetDiagramsManifest, "diagrams", normalizeSeedAssetDiagramFileName)
	if err != nil {
		return nil, err
	}
	if !found {
		return scanSeedAssetDiagrams(root)
	}
	items := make([]seedAssetDiagram, 0, len(names))
	for _, name := range names {
		engine, ok := seedAssetDiagramEngine(name)
		if !ok {
			return nil, fmt.Errorf("seed assets diagram %q uses an unsupported diagram source extension", name)
		}
		items = append(items, seedAssetDiagram{
			Name:   seedAssetDiagramName(name, engine),
			Engine: engine,
			Path:   filepath.Join("diagrams", name),
		})
	}
	return items, nil
}

func scanSeedAssetDiagrams(root string) ([]seedAssetDiagram, error) {
	diagramsDir := filepath.Join(root, "diagrams")
	entries, err := os.ReadDir(diagramsDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("read seed assets diagrams dir %s: %w", diagramsDir, err)
	}
	var items []seedAssetDiagram
	for _, entry := range entries {
		if entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			return nil, fmt.Errorf("stat seed assets diagram %s: %w", entry.Name(), err)
		}
		if info.Size() == 0 {
			continue
		}
		engine, ok := seedAssetDiagramEngine(entry.Name())
		if !ok {
			continue
		}
		items = append(items, seedAssetDiagram{
			Name:   seedAssetDiagramName(entry.Name(), engine),
			Engine: engine,
			Path:   filepath.Join("diagrams", entry.Name()),
		})
	}
	return items, nil
}

func normalizeSeedAssetDiagramFileName(raw string) (string, error) {
	return normalizeSeedAssetChildName("diagram", raw)
}

func normalizeSeedAssetChildName(kind, raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", fmt.Errorf("%s name is empty", kind)
	}
	if filepath.IsAbs(name) || strings.Contains(name, "/") || strings.Contains(name, "\\") {
		return "", fmt.Errorf("%s name must be a direct child name: %q", kind, raw)
	}
	clean := filepath.Clean(name)
	if clean != name || clean == "." || clean == ".." || strings.HasPrefix(clean, ".") {
		return "", fmt.Errorf("%s name must be a visible direct child name: %q", kind, raw)
	}
	return name, nil
}

func loadSeedAssetNameManifest(root, manifestName, label string, normalize func(string) (string, error)) ([]string, bool, error) {
	path := filepath.Join(root, manifestName)
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, false, nil
		}
		return nil, false, fmt.Errorf("read seed assets %s manifest %s: %w", label, path, err)
	}
	seen := map[string]int{}
	var names []string
	for i, raw := range strings.Split(string(data), "\n") {
		line := strings.TrimSpace(raw)
		if cut := strings.Index(line, "#"); cut >= 0 {
			line = strings.TrimSpace(line[:cut])
		}
		if line == "" {
			continue
		}
		name, err := normalize(line)
		if err != nil {
			return nil, true, fmt.Errorf("seed assets %s manifest %s line %d: %w", label, path, i+1, err)
		}
		if first, ok := seen[name]; ok {
			return nil, true, fmt.Errorf("seed assets %s manifest %s line %d duplicates %q from line %d", label, path, i+1, name, first)
		}
		seen[name] = i + 1
		names = append(names, name)
	}
	return names, true, nil
}

func ensureSeedAssetCodeset(ctx context.Context, db *gorm.DB, store seedObjectStore, ownerEmail, root string, item seedAssetCodeset) (*DemoCodesetSeedResult, error) {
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

func ensureSeedAssetArticle(db *gorm.DB, ownerID uuid.UUID, root string, item seedAssetArticle) error {
	articleDir, err := seedAssetChildPath(root, item.Path)
	if err != nil {
		return fmt.Errorf("seed assets article %q path: %w", item.Name, err)
	}
	info, err := os.Stat(articleDir)
	if err != nil {
		return fmt.Errorf("stat seed assets article %q path %s: %w", item.Name, articleDir, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("seed assets article %q path %s is not a directory", item.Name, articleDir)
	}

	markdownPath, err := seedAssetArticleMarkdownPath(articleDir)
	if err != nil {
		return fmt.Errorf("seed assets article %q: %w", item.Name, err)
	}
	markdownBytes, err := os.ReadFile(markdownPath)
	if err != nil {
		return fmt.Errorf("read seed assets article %q markdown: %w", item.Name, err)
	}
	markdown := strings.TrimSpace(string(markdownBytes))
	if markdown == "" {
		return fmt.Errorf("seed assets article %q markdown is empty", item.Name)
	}

	framework := ""
	if data, err := os.ReadFile(filepath.Join(articleDir, "framework.md")); err == nil {
		framework = string(data)
	} else if !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("read seed assets article %q framework: %w", item.Name, err)
	}

	collection, err := ensureDefaultCollectionForSeedAssets(db, ownerID)
	if err != nil {
		return err
	}
	tagsJSON, _ := json.Marshal([]string{"seed-assets", "article"})
	return upsertSeedAssetMarkdownDoc(db, collection.ID, ownerID,
		firstMarkdownTitle(markdown, item.Name), "📄", string(tagsJSON), markdown, framework)
}

func seedAssetArticleMarkdownPath(articleDir string) (string, error) {
	preferred := filepath.Join(articleDir, "article.md")
	if info, err := os.Stat(preferred); err == nil && !info.IsDir() {
		return preferred, nil
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return "", err
	}

	entries, err := os.ReadDir(articleDir)
	if err != nil {
		return "", err
	}
	var candidates []string
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || strings.HasPrefix(name, ".") || strings.EqualFold(name, "framework.md") {
			continue
		}
		if strings.EqualFold(filepath.Ext(name), ".md") || strings.EqualFold(filepath.Ext(name), ".markdown") {
			candidates = append(candidates, filepath.Join(articleDir, name))
		}
	}
	if len(candidates) == 1 {
		return candidates[0], nil
	}
	if len(candidates) == 0 {
		return "", errors.New("article.md not found")
	}
	return "", fmt.Errorf("multiple markdown files found; use article.md to disambiguate")
}

func ensureDefaultCollectionForSeedAssets(db *gorm.DB, ownerID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Where("owner_id = ? AND slug = ?", ownerID, "default").First(&existing).Error
	if err == nil {
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	collection := models.DocumentCollection{
		ID:          uuid.New(),
		OwnerID:     ownerID,
		Name:        "Seed Articles",
		Slug:        "default",
		Icon:        "📚",
		Description: "Seed asset articles for the demo account.",
	}
	if err := db.Create(&collection).Error; err != nil {
		var retry models.DocumentCollection
		if ferr := db.Where("owner_id = ? AND slug = ?", ownerID, "default").First(&retry).Error; ferr == nil {
			return &retry, nil
		}
		return nil, err
	}
	return &collection, nil
}

func upsertSeedAssetMarkdownDoc(db *gorm.DB, collectionID, ownerID uuid.UUID, title, icon, tagsJSON, markdown, framework string) error {
	var existing models.Document
	err := db.Where("collection_id = ? AND title = ?", collectionID, title).First(&existing).Error
	if err == nil {
		updates := map[string]any{}
		if existing.OwnerID != ownerID {
			updates["owner_id"] = ownerID
		}
		if existing.Visibility != models.DocumentVisibilityPrivate {
			updates["visibility"] = models.DocumentVisibilityPrivate
		}
		if existing.Markdown != markdown {
			updates["markdown"] = markdown
			updates["content"] = buildMinimalPlateContent(markdown)
			updates["word_count"] = len(strings.Fields(markdown))
		}
		if existing.Framework != framework {
			updates["framework"] = framework
		}
		if existing.Tags != tagsJSON {
			updates["tags"] = tagsJSON
		}
		if len(updates) > 0 {
			return db.Model(&existing).Updates(updates).Error
		}
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	doc := models.Document{
		ID:           uuid.New(),
		CollectionID: collectionID,
		OwnerID:      ownerID,
		Visibility:   models.DocumentVisibilityPrivate,
		Title:        title,
		Icon:         icon,
		Tags:         tagsJSON,
		Content:      buildMinimalPlateContent(markdown),
		Markdown:     markdown,
		Framework:    framework,
		WordCount:    len(strings.Fields(markdown)),
		CreatedBy:    ownerID,
	}
	return db.Create(&doc).Error
}

func buildMinimalPlateContent(markdown string) string {
	snippet := markdown
	if len(snippet) > 1000 {
		snippet = snippet[:1000]
	}
	node := []map[string]any{
		{
			"type":     "p",
			"children": []map[string]any{{"text": snippet}},
		},
	}
	b, err := json.Marshal(node)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func firstMarkdownTitle(markdown, fallback string) string {
	for _, line := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "# ") {
			title := strings.TrimSpace(strings.TrimPrefix(line, "# "))
			if title != "" {
				return title
			}
		}
	}
	return fallback
}

func ensureSeedAssetDiagram(db *gorm.DB, ownerID uuid.UUID, root string, item seedAssetDiagram) error {
	diagramPath, err := seedAssetChildPath(root, item.Path)
	if err != nil {
		return fmt.Errorf("seed assets diagram %q path: %w", item.Name, err)
	}
	info, err := os.Stat(diagramPath)
	if err != nil {
		return fmt.Errorf("stat seed assets diagram %q path %s: %w", item.Name, diagramPath, err)
	}
	if info.IsDir() {
		return fmt.Errorf("seed assets diagram %q path %s is a directory", item.Name, diagramPath)
	}
	if info.Size() == 0 {
		return fmt.Errorf("seed assets diagram %q path %s is empty", item.Name, diagramPath)
	}
	body, err := os.ReadFile(diagramPath)
	if err != nil {
		return fmt.Errorf("read seed assets diagram %q: %w", item.Name, err)
	}
	source := string(body)
	description := "Seed asset diagram: " + filepath.ToSlash(filepath.Clean(item.Path))

	return db.Transaction(func(tx *gorm.DB) error {
		var existing models.DiagramSet
		err := tx.Where("owner_id = ? AND name = ? AND engine = ?", ownerID, item.Name, item.Engine).
			First(&existing).Error
		if err == nil {
			return updateExistingSeedAssetDiagram(tx, &existing, ownerID, item, source, description)
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		row := models.DiagramSet{
			ID:              uuid.New(),
			Name:            item.Name,
			Engine:          item.Engine,
			Source:          source,
			Description:     description,
			ThumbnailStatus: models.ThumbnailPending,
			Author:          "seed-assets",
			SourceKind:      models.DiagramSourceUser,
			Visibility:      models.VisibilityPrivate,
			Status:          "draft",
			OwnerID:         ownerID,
			LatestVersionNo: 1,
		}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if err := createSeedAssetDiagramVersion(tx, row.ID, ownerID, 1, source); err != nil {
			return err
		}
		return ensureSeedAssetDiagramTags(tx, row.ID, item.Engine)
	})
}

func updateExistingSeedAssetDiagram(tx *gorm.DB, row *models.DiagramSet, ownerID uuid.UUID, item seedAssetDiagram, source, description string) error {
	updates := map[string]any{}
	if row.SourceKind != models.DiagramSourceUser {
		updates["source_kind"] = models.DiagramSourceUser
	}
	if row.Visibility != models.VisibilityPrivate {
		updates["visibility"] = models.VisibilityPrivate
	}
	if row.OwnerID != ownerID {
		updates["owner_id"] = ownerID
	}
	if row.Author != "seed-assets" {
		updates["author"] = "seed-assets"
	}
	if row.Description != description {
		updates["description"] = description
	}
	if row.Status == "" {
		updates["status"] = "draft"
	}
	if row.Source != source {
		nextVersion, err := nextSeedAssetDiagramVersionNo(tx, row.ID, row.LatestVersionNo)
		if err != nil {
			return err
		}
		updates["source"] = source
		updates["latest_version_no"] = nextVersion
		updates["thumbnail_status"] = models.ThumbnailPending
		if err := createSeedAssetDiagramVersion(tx, row.ID, ownerID, nextVersion, source); err != nil {
			return err
		}
	}
	if len(updates) > 0 {
		if err := tx.Model(row).Updates(updates).Error; err != nil {
			return err
		}
	}
	if err := ensureSeedAssetDiagramHasVersion(tx, row, ownerID, source); err != nil {
		return err
	}
	return ensureSeedAssetDiagramTags(tx, row.ID, item.Engine)
}

func ensureSeedAssetDiagramHasVersion(tx *gorm.DB, row *models.DiagramSet, ownerID uuid.UUID, source string) error {
	var count int64
	if err := tx.Model(&models.DiagramSetVersion{}).Where("diagram_set_id = ?", row.ID).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	versionNo := row.LatestVersionNo
	if versionNo < 1 {
		versionNo = 1
		if err := tx.Model(row).Update("latest_version_no", versionNo).Error; err != nil {
			return err
		}
	}
	return createSeedAssetDiagramVersion(tx, row.ID, ownerID, versionNo, source)
}

func nextSeedAssetDiagramVersionNo(tx *gorm.DB, diagramID uuid.UUID, latest int) (int, error) {
	var maxVersion int
	if err := tx.Model(&models.DiagramSetVersion{}).
		Where("diagram_set_id = ?", diagramID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error; err != nil {
		return 0, err
	}
	if latest > maxVersion {
		maxVersion = latest
	}
	return maxVersion + 1, nil
}

func createSeedAssetDiagramVersion(tx *gorm.DB, diagramID, ownerID uuid.UUID, versionNo int, source string) error {
	createdBy := ownerID
	v := models.DiagramSetVersion{
		ID:              uuid.New(),
		DiagramSetID:    diagramID,
		VersionNo:       versionNo,
		Title:           fmt.Sprintf("v%d - seed asset", versionNo),
		TemplateBody:    source,
		ContentSchema:   "{}",
		ThemeConfig:     "{}",
		ValidationRules: "{}",
		IsDefault:       versionNo == 1,
		CreatedBy:       &createdBy,
	}
	return tx.Create(&v).Error
}

func ensureSeedAssetDiagramTags(tx *gorm.DB, diagramID uuid.UUID, engine string) error {
	for _, tag := range []string{"seed-assets", engine} {
		var existing models.DiagramTag
		err := tx.Where("diagram_id = ? AND namespace = ? AND tag = ?", diagramID, models.DiagramTagUser, tag).
			First(&existing).Error
		if err == nil {
			continue
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		t := models.DiagramTag{
			DiagramID: diagramID,
			Namespace: models.DiagramTagUser,
			Tag:       tag,
			Weight:    1,
			Locked:    true,
		}
		if err := tx.Create(&t).Error; err != nil {
			return err
		}
	}
	return nil
}

func seedAssetDiagramEngine(filename string) (string, bool) {
	switch strings.ToLower(filepath.Ext(filename)) {
	case ".mmd":
		return "mermaid", true
	case ".dot", ".gv":
		return "graphviz", true
	case ".d2":
		return "d2", true
	case ".puml", ".plantuml":
		return "plantuml", true
	case ".drawio":
		return "drawio", true
	case ".excalidraw":
		return "excalidraw", true
	default:
		return "", false
	}
}

func seedAssetDiagramName(filename, engine string) string {
	return fmt.Sprintf("%s (%s)", strings.TrimSuffix(filename, filepath.Ext(filename)), engine)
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
	report, err := inventory.Scan(root)
	if err != nil {
		return "", err
	}
	order := []string{"go", "typescript", "python", "java", "rust", "cpp", "c"}
	best := ""
	var bestStats *inventory.LanguageStats
	for _, lang := range order {
		stats := report.Languages[lang]
		if stats == nil {
			continue
		}
		if bestStats == nil || seedLanguageStatsLess(bestStats, stats) {
			best = lang
			bestStats = stats
		}
	}
	return best, nil
}

func seedLanguageStatsLess(a, b *inventory.LanguageStats) bool {
	if a.Score != b.Score {
		return a.Score < b.Score
	}
	if a.Files != b.Files {
		return a.Files < b.Files
	}
	if a.LOC != b.LOC {
		return a.LOC < b.LOC
	}
	return a.Bytes < b.Bytes
}
