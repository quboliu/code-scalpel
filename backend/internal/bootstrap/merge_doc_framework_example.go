package bootstrap

import (
	"encoding/json"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Legacy paired-document title suffixes produced by an earlier seed scheme.
const (
	docSuffixFramework = " (框架)"
	docSuffixExample   = " (示例)"
)

// MergeDocFrameworkExample merges legacy paired documents — "xxx (框架)" and
// "xxx (示例)" — into a single document per topic:
//   - the example article stays as the document body (markdown);
//   - the framework skeleton moves into the document's framework field;
//   - attachments are merged (example wins on key conflict);
//   - the standalone framework document is deleted;
//   - the title loses its "(示例)" / "(框架)" suffix.
//
// task 202605201028-doc-collections-hf-redesign — the earlier seed wrongly
// split one logical document (body + skeleton) into two rows.
//
// Idempotent: after a merge no title carries a suffix, so a re-run matches
// nothing and is a no-op.
func MergeDocFrameworkExample(db *gorm.DB) error {
	var docs []models.Document
	if err := db.Find(&docs).Error; err != nil {
		return err
	}

	// Index framework documents by "collectionID\x00baseName".
	frameworkByKey := make(map[string]models.Document)
	for _, d := range docs {
		if strings.HasSuffix(d.Title, docSuffixFramework) {
			base := strings.TrimSuffix(d.Title, docSuffixFramework)
			frameworkByKey[d.CollectionID.String()+"\x00"+base] = d
		}
	}

	merged := 0
	consumedFramework := make(map[uuid.UUID]bool)
	for _, ex := range docs {
		if !strings.HasSuffix(ex.Title, docSuffixExample) {
			continue
		}
		base := strings.TrimSuffix(ex.Title, docSuffixExample)
		fw, paired := frameworkByKey[ex.CollectionID.String()+"\x00"+base]
		if !paired {
			// No paired framework — just drop the suffix.
			db.Model(&models.Document{}).Where("id = ?", ex.ID).Update("title", base)
			continue
		}

		updates := map[string]any{
			"title":     base,
			"icon":      "📄",
			"framework": fw.Markdown,
		}
		if attrs := mergeAttachmentsJSON(ex.Attachments, fw.Attachments); attrs != "" {
			updates["attachments"] = attrs
		}
		if err := db.Model(&models.Document{}).Where("id = ?", ex.ID).Updates(updates).Error; err != nil {
			slog.Warn("合并框架/示例文档失败", "title", base, "error", err)
			continue
		}
		if err := db.Delete(&models.Document{}, "id = ?", fw.ID).Error; err != nil {
			slog.Warn("删除独立框架文档失败", "title", fw.Title, "error", err)
			continue
		}
		consumedFramework[fw.ID] = true
		merged++
	}

	// Orphan framework docs (never paired with an example): drop the suffix so
	// they surface as ordinary documents instead of "(框架)"-suffixed entries.
	for _, fw := range frameworkByKey {
		if consumedFramework[fw.ID] {
			continue
		}
		base := strings.TrimSuffix(fw.Title, docSuffixFramework)
		db.Model(&models.Document{}).Where("id = ?", fw.ID).Update("title", base)
	}

	if merged > 0 {
		slog.Info("MergeDocFrameworkExample: 框架/示例文档已合并", "merged", merged)
	}
	return nil
}

// mergeAttachmentsJSON merges two jsonb attachment dicts; the primary dict wins
// on key conflicts. Returns "" when the secondary dict adds nothing.
func mergeAttachmentsJSON(primary, secondary string) string {
	p := map[string]any{}
	s := map[string]any{}
	if primary != "" {
		_ = json.Unmarshal([]byte(primary), &p)
	}
	if secondary != "" {
		_ = json.Unmarshal([]byte(secondary), &s)
	}
	added := false
	for k, v := range s {
		if _, exists := p[k]; !exists {
			p[k] = v
			added = true
		}
	}
	if !added {
		return ""
	}
	b, err := json.Marshal(p)
	if err != nil {
		return ""
	}
	return string(b)
}
