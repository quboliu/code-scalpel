package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDiagramParadigmReference 为 diagram_sets 表追加借用图范式的 body 快照列
// （Reference 兜底，ADR 0013 双轨之一 + Q3 决策）。
// 借用他人 public 图范式时同步缓存命中版本的 body / engine / version_no；
// 上游撤回（unpublish）或删除后回落该快照，保证创作不中断。
// AutoMigrate 会从模型自动加列；此函数作幂等保障（IF NOT EXISTS）。
//
// task 202606021800-market-reference-diagram-paradigm
func MigrateDiagramParadigmReference(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_body_snapshot text`,
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_snapshot_engine varchar(32)`,
		`ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_snapshot_version_no integer`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDiagramParadigmReference: bound paradigm snapshot columns ready")
	return nil
}
