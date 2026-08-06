package bootstrap

import (
	"fmt"
	"log/slog"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// MigrateJobQueueFairness backfills queue lane metadata for rows created before
// jobs had explicit scheduling lanes. Seed-assets projects are bulk workloads;
// everything else stays interactive so existing user-triggered jobs keep the
// latency semantics they had before the schema change.
func MigrateJobQueueFairness(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("db is nil")
	}
	if !db.Migrator().HasTable(&models.Job{}) {
		return nil
	}
	if !db.Migrator().HasColumn(&models.Job{}, "queue_lane") {
		return nil
	}

	seedBatch := db.Model(&models.Job{}).
		Where("(queue_lane = '' OR queue_lane IS NULL OR queue_lane = ?) AND project_id IN (?)",
			models.JobQueueLaneInteractive,
			db.Model(&models.Project{}).
				Select("id").
				Where("source_url LIKE ? OR name LIKE ?", "seed-assets://%", "seed-batch-%"),
		).
		Update("queue_lane", models.JobQueueLaneBatch)
	if seedBatch.Error != nil {
		return fmt.Errorf("backfill seed job queue lane: %w", seedBatch.Error)
	}

	interactive := db.Model(&models.Job{}).
		Where("queue_lane = '' OR queue_lane IS NULL").
		Update("queue_lane", models.JobQueueLaneInteractive)
	if interactive.Error != nil {
		return fmt.Errorf("backfill default job queue lane: %w", interactive.Error)
	}

	slog.Info("MigrateJobQueueFairness: queue lanes backfilled",
		"seed_batch_rows", seedBatch.RowsAffected,
		"default_interactive_rows", interactive.RowsAffected,
	)
	return nil
}
