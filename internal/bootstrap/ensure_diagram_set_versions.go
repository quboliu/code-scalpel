package bootstrap

import (
	"errors"
	"log/slog"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// EnsureBuiltinDiagramSetVersions backfills a v1 row in diagram_set_versions
// for every existing DiagramSet that doesn't have one yet. This is the bridge
// for the templates → diagram-sets fusion (task 202605182307): legacy
// builtin DiagramSets predate the version table, and new builtins seeded by
// EnsureBuiltinDiagramSetsFromTemplates / EnsureSystemDiagrams also need a
// matching v1 so the UI's version timeline and "save checkpoint" flow work
// out of the box.
//
// Idempotent: skips any (diagram_set_id, version_no=1) that already exists.
func EnsureBuiltinDiagramSetVersions(db *gorm.DB) error {
	if db == nil {
		return errors.New("db is nil")
	}

	var ids []uuid.UUID
	if err := db.Model(&models.DiagramSet{}).Pluck("id", &ids).Error; err != nil {
		return err
	}

	created := 0
	for _, id := range ids {
		// 单 diagram 的 (insert v1 + update latest_version_no) 在同一事务内，
		// 避免"v1 已建、latest 未刷"的半态导致下次启动 skip 但 latest 永远停在 0。
		// (task 202605190202 P1-7)
		err := db.Transaction(func(tx *gorm.DB) error {
			var existing models.DiagramSetVersion
			err := tx.Where("diagram_set_id = ? AND version_no = ?", id, 1).First(&existing).Error
			if err == nil {
				return nil // already backfilled — no-op
			}
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}

			var ds models.DiagramSet
			if err := tx.Where("id = ?", id).First(&ds).Error; err != nil {
				return err
			}

			v1 := models.DiagramSetVersion{
				DiagramSetID:    id,
				VersionNo:       1,
				Title:           "v1 — 初始版本",
				TemplateBody:    ds.Source,
				IR:              ds.IR,
				ContentSchema:   "{}",
				ThemeConfig:     "{}",
				ValidationRules: "{}",
				IsDefault:       true,
			}
			if err := tx.Create(&v1).Error; err != nil {
				return err
			}
			if ds.LatestVersionNo < 1 {
				if err := tx.Model(&ds).Update("latest_version_no", 1).Error; err != nil {
					return err
				}
			}
			created++
			return nil
		})
		if err != nil {
			slog.Warn("backfill v1 failed", "diagram_set_id", id, "error", err)
		}
	}

	if created > 0 {
		slog.Info("Backfilled diagram_set_versions v1", "count", created, "total", len(ids))
	}
	return nil
}
