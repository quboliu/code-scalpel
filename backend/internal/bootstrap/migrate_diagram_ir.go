package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDiagramIR adds the canonical Semantic IR columns for drawio Phase 1.
// Source remains the derived render cache; IR is nullable for legacy diagrams
// and for engines that still use direct DSL generation.
func MigrateDiagramIR(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS ir jsonb`,
		`ALTER TABLE diagram_set_versions ADD COLUMN IF NOT EXISTS ir jsonb`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDiagramIR: diagram IR columns ready")
	return nil
}
