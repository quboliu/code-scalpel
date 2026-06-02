package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDiagramParadigmBinding 为 diagram_sets 表追加 bound_diagram_template_version_id 列
// 并建索引（ADR 0014 §一 §6：DiagramSet↔图范式绑定，引擎须一致）。
// AutoMigrate 会从模型自动加列；此函数作幂等保障：即使在 AutoMigrate 之前被调用也不会报错
// （IF NOT EXISTS 保证安全）。
//
// task 202606012100-phase-c-aggregation（Slice 3 绑定 + 消费 + 防漂移）
func MigrateDiagramParadigmBinding(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_diagram_template_version_id uuid`,
		`CREATE INDEX IF NOT EXISTS idx_diagram_sets_bound_paradigm_version
		 ON diagram_sets (bound_diagram_template_version_id)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDiagramParadigmBinding: bound_diagram_template_version_id column and index ready")
	return nil
}
