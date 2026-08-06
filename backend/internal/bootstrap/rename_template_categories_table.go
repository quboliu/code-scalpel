package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// RenameTemplateCategoriesTable renames the legacy template_categories table to
// diagram_set_categories (task 202605200006). The templates system was retired
// in task 202605192312; this table survived because diagram_sets.category_id
// references it, so it is renamed to match its actual role.
//
// Must run BEFORE AutoMigrate so GORM matches the renamed DiagramSetCategory
// model. Idempotent: IF EXISTS makes re-runs and fresh databases (where the
// old table never existed) safe. PostgreSQL keeps the foreign key
// fk_diagram_sets_category valid automatically across the rename.
func RenameTemplateCategoriesTable(db *gorm.DB) error {
	if err := db.Exec(
		"ALTER TABLE IF EXISTS template_categories RENAME TO diagram_set_categories",
	).Error; err != nil {
		return err
	}
	slog.Info("RenameTemplateCategoriesTable: template_categories → diagram_set_categories (idempotent)")
	return nil
}
