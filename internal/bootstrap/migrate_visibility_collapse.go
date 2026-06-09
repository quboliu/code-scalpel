package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateVisibilityCollapse 把资产可见性词表收敛到北极星二元 {private, public}
// （ADR 0013，task 202606090513）。"system"（平台内置）不再用一个 magic 枚举值表达，
// 而是统一为 visibility='public' + owner_id=NULL；平台性由 owner_id IS NULL 承载，
// mutate 防御已改判 owner==nil（Slice 2a）。
//
// 收敛动作（幂等）：
//   - skills / document_templates / diagram_templates：visibility='system' → 'public'。
//   - document_templates：废弃的死档 'project' → 'private'（端到端零消费，兜底转换）。
//
// 数据可丢（seed 预载），但本迁移保证存量行也被转换，避免 read scope（已改 filter public）
// 漏掉旧 'system' 行导致平台资产从列表消失。
func MigrateVisibilityCollapse(db *gorm.DB) error {
	stmts := []string{
		`UPDATE skills SET visibility = 'public' WHERE visibility = 'system'`,
		`UPDATE document_templates SET visibility = 'public' WHERE visibility = 'system'`,
		`UPDATE document_templates SET visibility = 'private' WHERE visibility = 'project'`,
		`UPDATE diagram_templates SET visibility = 'public' WHERE visibility = 'system'`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateVisibilityCollapse: visibility system→public + project→private collapsed")
	return nil
}
