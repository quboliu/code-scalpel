package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDiagramFork 为 diagram_sets 表追加 forked_from_diagram_set_id 列
// 并建索引。AutoMigrate 会从模型自动加列；此函数作幂等保障：即使在
// AutoMigrate 之前被调用也不会报错（IF NOT EXISTS 保证安全）。
//
// task 202606012000-phase-b-asset-modules（market fork 功能）
func MigrateDiagramFork(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS forked_from_diagram_set_id uuid`,
		`CREATE INDEX IF NOT EXISTS idx_diagram_sets_forked_from
		 ON diagram_sets (forked_from_diagram_set_id)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDiagramFork: forked_from_diagram_set_id column and index ready")
	return nil
}
