package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateProfileCardJobs adds observability/recovery indexes that GORM cannot
// express, especially the PostgreSQL partial unique index for active attempts.
func MigrateProfileCardJobs(db *gorm.DB) error {
	stmts := []string{
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_active_profile_card_jobs
		 ON project_space_profile_jobs (project_id, source_job_id, locale)
		 WHERE status IN ('pending', 'processing')`,
		`CREATE INDEX IF NOT EXISTS idx_profile_card_jobs_project_recent
		 ON project_space_profile_jobs (project_id, created_at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_profile_card_jobs_status_heartbeat
		 ON project_space_profile_jobs (status, last_heartbeat_at)`,
		`CREATE INDEX IF NOT EXISTS idx_profile_card_jobs_dedupe_recent
		 ON project_space_profile_jobs (dedupe_key, created_at DESC)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateProfileCardJobs: indexes ready")
	return nil
}
