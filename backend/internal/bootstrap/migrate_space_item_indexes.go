package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateSpaceItemPathIndex switches the project-space unique index for path from
// "all rows" to "active rows only" so soft-deleted files no longer block
// reusing the same path.
func MigrateSpaceItemPathIndex(db *gorm.DB) error {
	stmts := []string{
		`DROP INDEX IF EXISTS idx_project_space_items_project_path`,
		`CREATE UNIQUE INDEX idx_project_space_items_project_path
		 ON project_space_items (project_id, path)
		 WHERE deleted_at IS NULL`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateSpaceItemPathIndex: partial unique index ready")
	return nil
}

// RollbackSpaceItemPathIndex restores the legacy non-partial unique index.
// Call this only for rollback drill-down operations.
func RollbackSpaceItemPathIndex(db *gorm.DB) error {
	stmts := []string{
		`DROP INDEX IF EXISTS idx_project_space_items_project_path`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_project_space_items_project_path
		 ON project_space_items (project_id, path)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("RollbackSpaceItemPathIndex: non-partial unique index restored")
	return nil
}
