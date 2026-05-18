package bootstrap

import (
	"embed"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 注意：与 seed_templates.go 中的 mermaidFS / graphvizFS / d2FS / plantumlFS 是
// 同样的 //go:embed 声明。Go 编译器对相同 embed 路径会复用同一份 binary 数据，
// 不会真的占用两份空间。这里独立 embed 是为了让本文件不依赖 seed_templates.go
// 内部变量的可见性。
//
//go:embed templates/mermaid/*.mmd
var diagMermaidFS embed.FS

//go:embed templates/graphviz/*.dot
var diagGraphvizFS embed.FS

//go:embed templates/d2/*.d2
var diagD2FS embed.FS

//go:embed templates/plantuml/*.puml
var diagPlantumlFS embed.FS

type diagFenceSpec struct {
	Lang   string // markdown fence 语言标识
	FS     embed.FS
	Dir    string
	Ext    string
	Engine string
}

var diagSpecs = []diagFenceSpec{
	{Lang: "mermaid", FS: diagMermaidFS, Dir: "templates/mermaid", Ext: ".mmd", Engine: "mermaid"},
	{Lang: "dot", FS: diagGraphvizFS, Dir: "templates/graphviz", Ext: ".dot", Engine: "graphviz"},
	{Lang: "d2", FS: diagD2FS, Dir: "templates/d2", Ext: ".d2", Engine: "d2"},
	{Lang: "plantuml", FS: diagPlantumlFS, Dir: "templates/plantuml", Ext: ".puml", Engine: "plantuml"},
}

// MigrateDiagramTemplatesToCollections 把 internal/bootstrap/templates/ 下的
// mermaid / graphviz / d2 / plantuml 全部样例源码 walk 一遍，每个文件作为一篇
// markdown 文档（fenced code block）插入到 demo admin 的默认 collection。
//
// 幂等：以 (collection_id, title) 去重，重复 boot 不会重复 insert。
// 失败：单文件失败不阻塞整体；最终用 slog.Info 汇报 created 计数。
//
// 设计动机：seed_templates.go 注释指向本函数（"See MigrateDiagramTemplatesToCollections"）
// 但该函数从未实装，导致 157 个样例文件躺在 repo 不入库 — 本函数补这个缺口。
func MigrateDiagramTemplatesToCollections(db *gorm.DB, adminUserID uuid.UUID) error {
	collection, err := ensureDefaultCollectionForMigration(db, adminUserID)
	if err != nil {
		return err
	}

	totalCreated := 0
	for _, spec := range diagSpecs {
		entries, err := spec.FS.ReadDir(spec.Dir)
		if err != nil {
			slog.Warn("读取 embed diagram 目录失败", "dir", spec.Dir, "error", err)
			continue
		}
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(e.Name(), spec.Ext) {
				continue
			}
			body, err := spec.FS.ReadFile(spec.Dir + "/" + e.Name())
			if err != nil {
				continue
			}
			baseName := strings.TrimSuffix(e.Name(), spec.Ext)
			title := fmt.Sprintf("%s (%s)", baseName, spec.Engine)

			// 去重
			var existing models.Document
			if err := db.Where("collection_id = ? AND title = ?", collection.ID, title).
				First(&existing).Error; err == nil {
				continue
			}

			md := fmt.Sprintf("# %s\n\n```%s\n%s\n```\n", title, spec.Lang, string(body))
			tagsJSON := fmt.Sprintf(`["%s","sample","builtin"]`, spec.Engine)

			doc := models.Document{
				CollectionID: collection.ID,
				Title:        title,
				Icon:         engineIcon(spec.Engine),
				Tags:         tagsJSON,
				Content:      buildMinimalPlateContent(md),
				Markdown:     md,
				WordCount:    len(strings.Fields(md)),
				CreatedBy:    adminUserID,
			}
			if err := db.Create(&doc).Error; err != nil {
				slog.Warn("插入 diagram 样例 doc 失败", "title", title, "error", err)
				continue
			}
			totalCreated++
		}
	}

	if totalCreated > 0 {
		slog.Info("Seeded diagram template documents", "count", totalCreated, "collection_id", collection.ID)
	}
	return nil
}

func engineIcon(engine string) string {
	switch engine {
	case "mermaid":
		return "🧜"
	case "graphviz":
		return "🌳"
	case "d2":
		return "📐"
	case "plantuml":
		return "🌿"
	default:
		return "📄"
	}
}
