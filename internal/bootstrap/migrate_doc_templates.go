package bootstrap

import (
	"encoding/json"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// MigrateDocTemplatesToCollections moves all kind='document' templates into the
// admin user's default document collection as Documents, then deletes the
// templates and their versions. Idempotent: safe to call multiple times.
func MigrateDocTemplatesToCollections(db *gorm.DB, adminUserID uuid.UUID) error {
	// 1. Find or create the admin user's default collection.
	collection, err := ensureDefaultCollectionForMigration(db, adminUserID)
	if err != nil {
		return err
	}

	// 2. Query all kind='document' templates.
	var templates []models.Template
	if err := db.Where("kind = ?", "document").Find(&templates).Error; err != nil {
		return err
	}
	if len(templates) == 0 {
		return nil
	}

	migrated := 0
	for i := range templates {
		tmpl := templates[i]

		// 3. Load default version (fallback to first by version_no asc).
		var version models.TemplateVersion
		verErr := db.Where("template_id = ? AND is_default = true", tmpl.ID).
			First(&version).Error
		if verErr != nil {
			// Fall back to the lowest version_no.
			verErr = db.Where("template_id = ?", tmpl.ID).
				Order("version_no ASC").
				First(&version).Error
		}

		markdown := ""
		contentJSON := "[]"
		if verErr == nil {
			markdown = version.TemplateBody
			if version.ContentJSON != nil && json.Valid([]byte(*version.ContentJSON)) {
				contentJSON = *version.ContentJSON
			} else {
				contentJSON = buildMinimalPlateContent(markdown)
			}
		} else {
			contentJSON = buildMinimalPlateContent("")
		}

		tagsJSON := tmpl.Tags
		if strings.TrimSpace(tagsJSON) == "" {
			tagsJSON = "[]"
		}

		doc := models.Document{
			CollectionID: collection.ID,
			Title:        tmpl.Name,
			Icon:         "📄",
			Tags:         tagsJSON,
			Content:      contentJSON,
			Markdown:     markdown,
			WordCount:    len(strings.Fields(markdown)),
			CreatedBy:    adminUserID,
		}

		// 4. Transactional: create document, break FK refs, delete versions, delete template.
		txErr := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Create(&doc).Error; err != nil {
				return err
			}
			// Break nullable foreign-key references from card_decks.
			if err := tx.Exec(
				"UPDATE card_decks SET template_id = NULL, template_version_id = NULL WHERE template_id = ?",
				tmpl.ID,
			).Error; err != nil {
				return err
			}
			// Delete NOT-NULL dependents: generation_runs and codeset_templates
			// point at markdown templates only for demo/dev data; no production
			// pipeline runs on document templates (they are pure prose).
			if err := tx.Exec(`DELETE FROM generation_context_items WHERE generation_run_id IN (SELECT id FROM generation_runs WHERE template_id = ?)`, tmpl.ID).Error; err != nil {
				return err
			}
			if err := tx.Exec(`DELETE FROM generation_artifacts WHERE generation_run_id IN (SELECT id FROM generation_runs WHERE template_id = ?)`, tmpl.ID).Error; err != nil {
				return err
			}
			if err := tx.Exec(`DELETE FROM generation_feedback WHERE generation_run_id IN (SELECT id FROM generation_runs WHERE template_id = ?)`, tmpl.ID).Error; err != nil {
				return err
			}
			if err := tx.Exec("DELETE FROM generation_runs WHERE template_id = ?", tmpl.ID).Error; err != nil {
				return err
			}
			if err := tx.Exec("DELETE FROM codeset_templates WHERE template_id = ?", tmpl.ID).Error; err != nil {
				return err
			}
			if err := tx.Where("template_id = ?", tmpl.ID).
				Delete(&models.TemplateVersion{}).Error; err != nil {
				return err
			}
			if err := tx.Delete(&tmpl).Error; err != nil {
				return err
			}
			return nil
		})
		if txErr != nil {
			slog.Warn("迁移文档模板失败", "slug", tmpl.Slug, "error", txErr)
			continue
		}
		migrated++
	}

	if migrated > 0 {
		slog.Info("文档模板迁移完成", "migrated", migrated, "collection_id", collection.ID)
	}
	return nil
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
		Visibility:  "private",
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
