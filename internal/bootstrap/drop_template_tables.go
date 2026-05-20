package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// DropLegacyTemplateTables physically removes the retired templates-system
// tables (task 202605192312 / M7). The templates system has been fully
// replaced by diagram-sets + doc-collections; these 5 tables carry 0 rows.
//
// The category table is intentionally NOT dropped — diagram_sets keeps a
// foreign key (fk_diagram_sets_category) referencing it. It survives M7 and
// is renamed to diagram_set_categories in task 202605200006.
//
// Idempotent: DROP TABLE IF EXISTS + CASCADE makes re-runs and fresh
// databases (where the tables never existed) safe.
func DropLegacyTemplateTables(db *gorm.DB) error {
	// Leaf-first order; CASCADE covers any remaining foreign-key edges.
	stmts := []string{
		"DROP TABLE IF EXISTS document_links CASCADE",
		"DROP TABLE IF EXISTS template_extractions CASCADE",
		"DROP TABLE IF EXISTS codeset_templates CASCADE",
		"DROP TABLE IF EXISTS template_versions CASCADE",
		"DROP TABLE IF EXISTS templates CASCADE",
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("DropLegacyTemplateTables: legacy templates tables removed (idempotent)")
	return nil
}
