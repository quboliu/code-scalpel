package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateParadigmExtractionJobs 安装 GORM 无法按项目约定表达的 active 任务局部唯一索引。
// 同一资产可保留多条终态历史，但同时最多只能存在一条 pending / processing 任务。
func MigrateParadigmExtractionJobs(db *gorm.DB) error {
	if err := db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_paradigm_extraction_jobs_active_asset
		 ON paradigm_extraction_jobs (asset_kind, asset_id)
		 WHERE status IN ('pending', 'processing')`).Error; err != nil {
		return err
	}
	slog.Info("MigrateParadigmExtractionJobs: active-job partial unique index ready")
	return nil
}
