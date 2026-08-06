package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDocumentSourceSpaceItem 为 documents 表追加 source_space_item_id 列
// 并建索引。AutoMigrate 会从模型自动加列；此函数作幂等保障：即使在
// AutoMigrate 之前被调用也不会报错（IF NOT EXISTS 保证安全）。
//
// task 202606012200-phase-c2-promote（Phase C2 按需提升语义）
func MigrateDocumentSourceSpaceItem(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_space_item_id uuid`,
		`CREATE INDEX IF NOT EXISTS idx_documents_source_space_item_id
		 ON documents (source_space_item_id)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDocumentSourceSpaceItem: source_space_item_id column and index ready")
	return nil
}
