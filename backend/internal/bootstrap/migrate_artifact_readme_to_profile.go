package bootstrap

import (
	"fmt"
	"log/slog"

	"gorm.io/gorm"
)

// MigrateArtifactReadmeToProfile 把历史的 readme 文轨更名为 profile 轨（task
// 202606121148-profile-card-unification）。Profile Card 与文轨合一后，「readme」
// 命名与项目作者自带的 README 撞车，全链路更名为「profile（项目画像）」。
//
// 数据全是 seed，直接 UPDATE：
//   - artifact_runs.track   'readme'        → 'profile'
//   - jobs.job_type         'artifact.readme' → 'artifact.profile'
//
// 幂等可重入：再次执行时已无匹配行，RowsAffected=0，不报错。
func MigrateArtifactReadmeToProfile(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("artifact readme→profile migration database is not configured")
	}

	if db.Migrator().HasTable("artifact_runs") {
		res := db.Table("artifact_runs").
			Where("track = ?", "readme").
			Update("track", "profile")
		if res.Error != nil {
			return fmt.Errorf("rename artifact_runs.track readme→profile: %w", res.Error)
		}
		if res.RowsAffected > 0 {
			slog.Info("artifact track renamed readme→profile", "table", "artifact_runs", "rows", res.RowsAffected)
		}
	}

	if db.Migrator().HasTable("jobs") {
		res := db.Table("jobs").
			Where("job_type = ?", "artifact.readme").
			Update("job_type", "artifact.profile")
		if res.Error != nil {
			return fmt.Errorf("rename jobs.job_type artifact.readme→artifact.profile: %w", res.Error)
		}
		if res.RowsAffected > 0 {
			slog.Info("artifact job_type renamed readme→profile", "table", "jobs", "rows", res.RowsAffected)
		}
	}

	return nil
}
