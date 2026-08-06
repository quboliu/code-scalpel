package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// DropWritingParadigmTables physically removes the retired writing paradigm
// system (task 202607160953-writing-paradigm-consolidation, 阶段 B).
//
// 前置：阶段 A 已完成——两份平台章法经 0137 汲取迁移进统一范式（实证在库），
// 代码/路由/seed 全删并部署验证绿；documents.bound_template_version_id 与
// 三张管线表的 document_template_version_id 列实证全 NULL（零用户数据）。
//
// Idempotent: IF EXISTS 使重跑与 fresh DB（表列从未存在）都安全。
func DropWritingParadigmTables(db *gorm.DB) error {
	stmts := []string{
		"DROP TABLE IF EXISTS document_template_versions CASCADE",
		"DROP TABLE IF EXISTS document_templates CASCADE",
		"ALTER TABLE documents DROP COLUMN IF EXISTS bound_template_version_id",
		"ALTER TABLE doc_creation_plans DROP COLUMN IF EXISTS document_template_version_id",
		"ALTER TABLE doc_creation_presets DROP COLUMN IF EXISTS document_template_version_id",
		"ALTER TABLE document_revisions DROP COLUMN IF EXISTS document_template_version_id",
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("migration: dropped retired writing paradigm tables and binding columns",
		"task", "202607160953-writing-paradigm-consolidation")
	return nil
}
