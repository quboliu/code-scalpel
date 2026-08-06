package worker

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func saveFingerprintsLoadPatch(
	ctx context.Context,
	tx *gorm.DB,
	run *models.AnalysisRun,
	projectID uuid.UUID,
	existing map[string]*models.ProjectFileFingerprint,
	newFps map[string]*models.ProjectFileFingerprint,
) error {
	if run == nil {
		return fmt.Errorf("analysis run is nil")
	}
	if len(existing) > 0 && len(newFps) == 0 {
		return fmt.Errorf(
			"refusing to save empty fingerprints over %d existing (project_id=%s, run_id=%s)",
			len(existing), projectID, run.ID,
		)
	}

	return tx.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		for _, fp := range newFps {
			if fp == nil {
				continue
			}
			fp.ProjectID = projectID
			fp.LastAnalyzedRun = run.ID
			fp.LastAnalyzedAt = now
			fp.LastSeenAt = now
			fp.UpdatedAt = now

			if err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{{Name: "project_id"}, {Name: "file_path"}},
				DoUpdates: clause.AssignmentColumns([]string{
					"language",
					"content_hash",
					"last_analyzed_at",
					"last_analyzed_run",
					"last_seen_at",
					"updated_at",
				}),
			}).Create(fp).Error; err != nil {
				return fmt.Errorf("upsert fingerprint %s: %w", fp.FilePath, err)
			}
		}

		if err := tx.Where(
			"project_id = ? AND last_seen_at < ?",
			projectID,
			run.StartedAt,
		).Delete(&models.ProjectFileFingerprint{}).Error; err != nil {
			return fmt.Errorf("delete stale fingerprints: %w", err)
		}

		return nil
	})
}
