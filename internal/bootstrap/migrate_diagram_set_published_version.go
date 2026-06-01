package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDiagramSetPublishedVersion installs the FK/index that GORM cannot
// express for DiagramSet.PublishedVersionNo. AutoMigrate creates the nullable
// column from the model; the ADD COLUMN remains here so the migration is safe
// even if called before a full schema sync in a future bootstrap shuffle.
func MigrateDiagramSetPublishedVersion(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS published_version_no integer`,
		`CREATE INDEX IF NOT EXISTS idx_diagram_sets_published_version
		 ON diagram_sets (published_version_no)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_dsv_set_version
		 ON diagram_set_versions (diagram_set_id, version_no)`,
		`ALTER TABLE diagram_sets DROP CONSTRAINT IF EXISTS fk_diagram_sets_published_version`,
		`ALTER TABLE diagram_sets ADD CONSTRAINT fk_diagram_sets_published_version
		 FOREIGN KEY (id, published_version_no)
		 REFERENCES diagram_set_versions(diagram_set_id, version_no)
		 ON UPDATE CASCADE
		 ON DELETE SET NULL (published_version_no)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDiagramSetPublishedVersion: published version FK ready")
	return nil
}
