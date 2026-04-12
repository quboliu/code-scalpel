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

//go:embed templates/markdown/*.md
var markdownFS embed.FS

//go:embed templates/markdown_examples/*.md
var markdownExamplesFS embed.FS

// DocTemplateMeta holds display metadata for a built-in document template.
type DocTemplateMeta struct {
	Name    string
	Summary string
	Tags    []string
}

// DocTemplateRegistry maps filename (without extension) to display metadata.
var DocTemplateRegistry = map[string]DocTemplateMeta{
	"transformer-paper-roadmap": {
		Name:    "Transformer 架构深入学习：论文阅读路线图",
		Summary: "系统化的 Transformer 论文阅读路径，从奠基工作到前沿研究",
		Tags:    []string{"AI", "Transformer", "论文路线图"},
	},
	"bert-gpt-transformer-comparison": {
		Name:    "BERT 和 GPT 架构对比及与 Transformer 的关系",
		Summary: "BERT 与 GPT 的架构差异、训练方式对比，以及与 Transformer 的继承关系",
		Tags:    []string{"AI", "BERT", "GPT", "Transformer"},
	},
	"distributed-systems-core": {
		Name:    "分布式系统核心问题",
		Summary: "一致性、容错、分区三大核心问题的定义、解决方案与工程权衡",
		Tags:    []string{"分布式系统", "CAP", "共识"},
	},
	"cloud-native-database": {
		Name:    "云原生数据库基本架构和要解决的问题",
		Summary: "存算分离、弹性扩缩容、全球部署等云原生数据库核心架构与问题",
		Tags:    []string{"数据库", "云原生", "存算分离"},
	},
	"pg-mysql-locks": {
		Name:    "PostgreSQL 和 MySQL 的锁分别介绍和对比",
		Summary: "PG 与 MySQL 的锁类型、MVCC 实现、死锁检测机制的深度对比",
		Tags:    []string{"PostgreSQL", "MySQL", "锁", "并发控制"},
	},
	"pg-mysql-indexes": {
		Name:    "PostgreSQL 和 MySQL 的索引分别介绍和对比",
		Summary: "PG 的 B-Tree/GIN/BRIN 等丰富索引类型 vs MySQL 聚簇索引体系的对比",
		Tags:    []string{"PostgreSQL", "MySQL", "索引"},
	},
	"pg-mysql-logging": {
		Name:    "PostgreSQL 和 MySQL 的日志系统分别介绍和对比",
		Summary: "PG 的统一 WAL vs MySQL 的 Redo/Undo/Binlog 多层日志体系对比",
		Tags:    []string{"PostgreSQL", "MySQL", "WAL", "日志"},
	},
	"io-uring-epoll": {
		Name:    "io_uring 和 epoll 的分别介绍和深度对比",
		Summary: "Linux 高性能 I/O 的两种范式：事件驱动 epoll vs 异步完成 io_uring",
		Tags:    []string{"Linux", "io_uring", "epoll", "系统编程"},
	},
	"http-comparison": {
		Name:    "HTTP/1.1, HTTP/2, HTTP/3 的分别介绍和深度对比",
		Summary: "HTTP 三代协议的核心特性、性能对比与迁移部署建议",
		Tags:    []string{"HTTP", "QUIC", "网络协议"},
	},
	"raft-vr-comparison": {
		Name:    "Raft 和 Viewstamped Replication 的分别介绍和深度对比",
		Summary: "两种等价共识协议的设计哲学、协议流程与工程实现对比",
		Tags:    []string{"分布式系统", "Raft", "VR", "共识"},
	},
}

// ReadDocFrameworkFile reads the embedded framework markdown for the given registry key.
func ReadDocFrameworkFile(baseName string) ([]byte, error) {
	return markdownFS.ReadFile("templates/markdown/" + baseName + ".md")
}

// EnsureSystemTemplates seeds built-in diagram and document templates into the database.
// Reads embedded files from templates/ directories. Uses slug for dedup.
func EnsureSystemTemplates(db *gorm.DB) error {
	var created int

	// Diagram templates (kind='diagram') are no longer seeded; they have been
	// migrated to the per-user default document collection as fenced markdown
	// code blocks. See bootstrap.MigrateDiagramTemplatesToCollections.
	// The embed FS variables above and seedFromFS helper are retained as dead
	// code for historical reference and potential future re-seeding.
	_ = mermaidFS
	_ = graphvizFS
	_ = d2FS
	_ = plantumlFS
	// Document templates (kind='document') are no longer seeded as templates;
	// they have been migrated to the per-user default document collection.
	// See bootstrap.MigrateDocTemplatesToCollections.

	if created > 0 {
		slog.Info("系统模板导入完成", "created", created)
	}
	return nil
}

// seedDocTemplates seeds markdown document templates with their example articles.
func seedDocTemplates(db *gorm.DB) int {
	entries, err := markdownFS.ReadDir("templates/markdown")
	if err != nil {
		slog.Warn("读取嵌入文档模板目录失败", "error", err)
		return 0
	}

	created := 0
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".md") {
			continue
		}

		baseName := strings.TrimSuffix(entry.Name(), ".md")
		meta, ok := DocTemplateRegistry[baseName]
		if !ok {
			continue
		}

		slug := fmt.Sprintf("sys-doc-%s", slugify(baseName))

		// Skip if already exists
		var existing models.Template
		if err := db.Where("slug = ?", slug).First(&existing).Error; err == nil {
			continue
		} else if !errors.Is(err, gorm.ErrRecordNotFound) {
			continue
		}

		// Read template framework
		frameworkBody, err := markdownFS.ReadFile(filepath.Join("templates/markdown", entry.Name()))
		if err != nil {
			slog.Warn("读取文档模板文件失败", "file", entry.Name(), "error", err)
			continue
		}

		// Read example article
		var exampleBody string
		exampleBytes, err := markdownExamplesFS.ReadFile(filepath.Join("templates/markdown_examples", entry.Name()))
		if err == nil {
			exampleBody = string(exampleBytes)
		}

		tagsJSON, _ := json.Marshal(meta.Tags)

		// Store framework in theme_config, example article in template_body.
		// This way the list API (which only returns template_body) shows the example article preview.
		themeConfig := "{}"
		if len(frameworkBody) > 0 {
			tc, _ := json.Marshal(map[string]string{"framework": string(frameworkBody)})
			themeConfig = string(tc)
		}

		// template_body = example article (for list preview); theme_config.framework = skeleton
		bodyForVersion := string(frameworkBody)
		if exampleBody != "" {
			bodyForVersion = exampleBody
		}

		tmpl := models.Template{
			Kind:       "document",
			Engine:     "markdown",
			Name:       meta.Name,
			Slug:       slug,
			Summary:    meta.Summary,
			Tags:       string(tagsJSON),
			Status:     "active",
			Visibility: "system",
		}
		if err := db.Create(&tmpl).Error; err != nil {
			slog.Warn("创建系统文档模板失败", "slug", slug, "error", err)
			continue
		}

		version := models.TemplateVersion{
			TemplateID:   tmpl.ID,
			VersionNo:    1,
			Title:        "Initial",
			TemplateBody: bodyForVersion,
			ThemeConfig:  themeConfig,
			IsDefault:    true,
		}
		if err := db.Create(&version).Error; err != nil {
			slog.Warn("创建系统文档模板版本失败", "slug", slug, "error", err)
			continue
		}

		db.Model(&tmpl).Update("latest_version_no", 1)
		created++
	}

	return created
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
