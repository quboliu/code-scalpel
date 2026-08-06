package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// DropDiagramParadigmTables physically removes the retired engine-bound
// diagram paradigm system (task 202607160307-diagram-paradigm-consolidation).
//
// 收编依据：生产库实证 diagram_templates / diagram_template_versions 均为
// 0 行、diagram_sets 绑定列全 NULL；统一范式（paradigms 双链）已全覆盖。
// 用户裁决「汲取-融合-彻底丢弃」——消费路径已切统一范式（drawchat
// implicitDiagramReference + worker artifact 统一表 loader），此处为阶段 B
// 物理删除：两张空表 + diagram_sets 上的 4 个绑定列。
//
// Idempotent: IF EXISTS 使重跑与 fresh DB（表列从未存在）都安全。
func DropDiagramParadigmTables(db *gorm.DB) error {
	stmts := []string{
		"DROP TABLE IF EXISTS diagram_template_versions CASCADE",
		"DROP TABLE IF EXISTS diagram_templates CASCADE",
		"DROP INDEX IF EXISTS idx_diagram_sets_bound_paradigm_version",
		"ALTER TABLE diagram_sets DROP COLUMN IF EXISTS bound_diagram_template_version_id",
		"ALTER TABLE diagram_sets DROP COLUMN IF EXISTS bound_paradigm_body_snapshot",
		"ALTER TABLE diagram_sets DROP COLUMN IF EXISTS bound_paradigm_snapshot_engine",
		"ALTER TABLE diagram_sets DROP COLUMN IF EXISTS bound_paradigm_snapshot_version_no",
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("migration: dropped retired diagram paradigm tables and binding columns",
		"task", "202607160307-diagram-paradigm-consolidation")
	return nil
}
