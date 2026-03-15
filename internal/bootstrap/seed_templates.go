package bootstrap

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

//go:embed templates/mermaid/*.mmd
var mermaidFS embed.FS

//go:embed templates/graphviz/*.dot
var graphvizFS embed.FS

//go:embed templates/d2/*.d2
var d2FS embed.FS

//go:embed templates/plantuml/*.puml
var plantumlFS embed.FS

// EnsureSystemTemplates seeds built-in diagram templates into the database.
// Reads embedded files from templates/ directories. Uses slug for dedup.
func EnsureSystemTemplates(db *gorm.DB) error {
	var created int

	created += seedFromFS(db, mermaidFS, "templates/mermaid", "mermaid", ".mmd")
	created += seedFromFS(db, graphvizFS, "templates/graphviz", "graphviz", ".dot")
	created += seedFromFS(db, d2FS, "templates/d2", "d2", ".d2")
	created += seedFromFS(db, plantumlFS, "templates/plantuml", "plantuml", ".puml")

	if created > 0 {
		slog.Info("系统模板导入完成", "created", created)
	}
	return nil
}

func seedFromFS(db *gorm.DB, fsys embed.FS, dir, engine, ext string) int {
	entries, err := fsys.ReadDir(dir)
	if err != nil {
		slog.Warn("读取嵌入模板目录失败", "dir", dir, "error", err)
		return 0
	}

	created := 0
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ext) {
			continue
		}

		body, err := fsys.ReadFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			slog.Warn("读取嵌入模板文件失败", "file", entry.Name(), "error", err)
			continue
		}

		name := strings.TrimSuffix(entry.Name(), ext)
		slug := fmt.Sprintf("sys-%s-%s", engine, slugify(name))

		// Skip if already exists
		var existing models.Template
		if err := db.Where("slug = ?", slug).First(&existing).Error; err == nil {
			continue
		} else if !errors.Is(err, gorm.ErrRecordNotFound) {
			continue
		}

		tagsJSON, _ := json.Marshal([]string{engine})

		tmpl := models.Template{
			Kind:       "diagram",
			Engine:     engine,
			Name:       name,
			Slug:       slug,
			Summary:    fmt.Sprintf("%s diagram: %s", engine, name),
			Tags:       string(tagsJSON),
			Status:     "active",
			Visibility: "system",
		}
		if err := db.Create(&tmpl).Error; err != nil {
			slog.Warn("创建系统模板失败", "slug", slug, "error", err)
			continue
		}

		version := models.TemplateVersion{
			TemplateID:   tmpl.ID,
			VersionNo:    1,
			Title:        "Initial",
			TemplateBody: string(body),
			IsDefault:    true,
		}
		if err := db.Create(&version).Error; err != nil {
			slog.Warn("创建系统模板版本失败", "slug", slug, "error", err)
			continue
		}

		db.Model(&tmpl).Update("latest_version_no", 1)
		created++
	}

	return created
}

func slugify(text string) string {
	s := strings.ToLower(strings.TrimSpace(text))
	s = strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			return r
		}
		if r == ' ' || r == '_' || r == '.' {
			return '-'
		}
		// Keep Chinese characters for readable slugs
		if r >= 0x4e00 && r <= 0x9fff {
			return r
		}
		return -1
	}, s)
	// Remove consecutive dashes
	for strings.Contains(s, "--") {
		s = strings.ReplaceAll(s, "--", "-")
	}
	s = strings.Trim(s, "-")
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}
