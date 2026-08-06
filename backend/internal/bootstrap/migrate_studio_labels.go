package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateStudioLabels installs the constraints/indexes for the Studio label
// feature that AutoMigrate cannot fully express: the join tables' foreign keys
// (with ON DELETE CASCADE so deleting a label or an asset cleans memberships)
// and the supporting lookup indexes. AutoMigrate creates the three tables and
// the (owner_id, name) unique index from the models; this runs afterwards.
//
// Task 202606010014-studio-user-creation-home / S7.
func MigrateStudioLabels(db *gorm.DB) error {
	stmts := []string{
		// 反向查找索引：按 asset 找它挂了哪些标签（detach / 卡片展示）。
		`CREATE INDEX IF NOT EXISTS idx_label_diagram_sets_diagram
		 ON label_diagram_sets (diagram_set_id)`,
		`CREATE INDEX IF NOT EXISTS idx_label_documents_document
		 ON label_documents (document_id)`,

		// 删标签 → 级联清成员；删 asset → 级联清成员。
		`ALTER TABLE label_diagram_sets DROP CONSTRAINT IF EXISTS fk_label_diagram_sets_label`,
		`ALTER TABLE label_diagram_sets ADD CONSTRAINT fk_label_diagram_sets_label
		 FOREIGN KEY (label_id) REFERENCES studio_labels(id) ON DELETE CASCADE`,
		`ALTER TABLE label_diagram_sets DROP CONSTRAINT IF EXISTS fk_label_diagram_sets_diagram`,
		`ALTER TABLE label_diagram_sets ADD CONSTRAINT fk_label_diagram_sets_diagram
		 FOREIGN KEY (diagram_set_id) REFERENCES diagram_sets(id) ON DELETE CASCADE`,

		`ALTER TABLE label_documents DROP CONSTRAINT IF EXISTS fk_label_documents_label`,
		`ALTER TABLE label_documents ADD CONSTRAINT fk_label_documents_label
		 FOREIGN KEY (label_id) REFERENCES studio_labels(id) ON DELETE CASCADE`,
		`ALTER TABLE label_documents DROP CONSTRAINT IF EXISTS fk_label_documents_document`,
		`ALTER TABLE label_documents ADD CONSTRAINT fk_label_documents_document
		 FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateStudioLabels: label tables FK/index ready")
	return nil
}
