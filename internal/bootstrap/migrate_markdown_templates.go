package bootstrap

import (
	"encoding/json"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// MigrateMarkdownTemplatesToCollections 把 internal/bootstrap/templates/markdown/*.md
// 与 templates/markdown_examples/*.md 配对入库 — 每个主题 1 篇 document：示例文章
// 作为正文（markdown），框架骨架写入 framework 字段（task 202605201028）。
// 复用 seed_templates.go 中已有的 DocTemplateRegistry 元数据（显示名 + 标签）。
//
// 幂等：以 (collection_id, title) 去重。
//
// 设计动机：原 seedDocTemplates 函数走 templates 表中间态后再 migrate，链路断裂
// （EnsureSystemTemplates 注释停止 seed → migrate 找不到 templates 行 → 空跑）。
// 本函数直接从 embed FS → documents 表，跳过 templates 中间态。
func MigrateMarkdownTemplatesToCollections(db *gorm.DB, adminUserID uuid.UUID) error {
	collection, err := ensureDefaultCollectionForMigration(db, adminUserID)
	if err != nil {
		return err
	}

	entries, err := markdownFS.ReadDir("templates/markdown")
	if err != nil {
		return err
	}

	totalCreated := 0
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
			continue
		}
		baseName := strings.TrimSuffix(e.Name(), ".md")
		meta, ok := DocTemplateRegistry[baseName]
		if !ok {
			continue
		}

		framework, _ := markdownFS.ReadFile("templates/markdown/" + e.Name())
		example, _ := markdownExamplesFS.ReadFile("templates/markdown_examples/" + e.Name())

		tagsJSON, _ := json.Marshal(meta.Tags)

		// 每个主题 1 篇文档：示例文章作正文，框架骨架入 framework 字段。
		// 无示例文件时退化为「正文即框架内容、framework 留空」。
		body := string(example)
		fw := string(framework)
		if body == "" {
			body, fw = fw, ""
		}
		if upsertMarkdownDoc(db, collection.ID, adminUserID,
			meta.Name, "📄", string(tagsJSON), body, fw) {
			totalCreated++
		}
	}

	if totalCreated > 0 {
		slog.Info("Seeded markdown template documents", "count", totalCreated, "collection_id", collection.ID)
	}
	return nil
}

// upsertMarkdownDoc 检查并插入一篇 markdown 文档。返回 true 表示新插入。
func upsertMarkdownDoc(db *gorm.DB, collectionID, createdBy uuid.UUID,
	title, icon, tagsJSON, markdown, framework string) bool {
	var existing models.Document
	if err := db.Where("collection_id = ? AND title = ?", collectionID, title).
		First(&existing).Error; err == nil {
		return false
	}

	doc := models.Document{
		CollectionID: collectionID,
		OwnerID:      createdBy,
		Visibility:   models.DocumentVisibilityPrivate,
		Title:        title,
		Icon:         icon,
		Tags:         tagsJSON,
		Content:      buildMinimalPlateContent(markdown),
		Markdown:     markdown,
		Framework:    framework,
		WordCount:    len(strings.Fields(markdown)),
		CreatedBy:    createdBy,
	}
	if err := db.Create(&doc).Error; err != nil {
		slog.Warn("插入 markdown 样例 doc 失败", "title", title, "error", err)
		return false
	}
	return true
}

// ensureDefaultCollectionForMigration finds or creates the owner's default
// document collection without depending on the service layer.
func ensureDefaultCollectionForMigration(db *gorm.DB, ownerID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Where("owner_id = ? AND slug = ?", ownerID, "default").First(&existing).Error
	if err == nil {
		return &existing, nil
	}
	if err != gorm.ErrRecordNotFound {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     ownerID,
		Name:        "我的文档",
		Slug:        "default",
		Icon:        "📚",
		Description: "内置文档集",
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

// buildMinimalPlateContent returns a minimal Plate JSON document embedding the
// first 1000 chars of the provided markdown as a single paragraph.
func buildMinimalPlateContent(markdown string) string {
	snippet := markdown
	if len(snippet) > 1000 {
		snippet = snippet[:1000]
	}
	node := []map[string]interface{}{
		{
			"type":     "p",
			"children": []map[string]interface{}{{"text": snippet}},
		},
	}
	b, err := json.Marshal(node)
	if err != nil {
		return "[]"
	}
	return string(b)
}
