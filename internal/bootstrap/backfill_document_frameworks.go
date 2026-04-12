package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// BackfillDocumentFrameworks fills the framework field on documents that came
// from migrated system markdown templates. Looks up by document.title against
// DocTemplateRegistry, then reads the embed markdown skeleton and writes it
// into documents.framework. Idempotent: skips documents that already have a
// non-empty framework.
func BackfillDocumentFrameworks(db *gorm.DB) error {
	var docs []models.Document
	if err := db.Where("framework = '' OR framework IS NULL").Find(&docs).Error; err != nil {
		return err
	}

	// Build a reverse index: display name -> registry base key.
	nameToKey := make(map[string]string, len(DocTemplateRegistry))
	for key, meta := range DocTemplateRegistry {
		nameToKey[meta.Name] = key
	}

	backfilled := 0
	for i := range docs {
		doc := docs[i]
		baseName, ok := nameToKey[doc.Title]
		if !ok {
			continue
		}
		content, err := ReadDocFrameworkFile(baseName)
		if err != nil {
			slog.Warn("读取文档 framework 文件失败", "base", baseName, "error", err)
			continue
		}
		if len(content) == 0 {
			continue
		}
		if err := db.Model(&models.Document{}).
			Where("id = ?", doc.ID).
			Update("framework", string(content)).Error; err != nil {
			slog.Warn("回填 framework 失败", "id", doc.ID, "error", err)
			continue
		}
		backfilled++
	}

	if backfilled > 0 {
		slog.Info("文档 framework 回填完成", "count", backfilled)
	}
	return nil
}
