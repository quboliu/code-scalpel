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
		var existing models.DiagramSetVersion
		err := db.Where("diagram_set_id = ? AND version_no = ?", id, 1).First(&existing).Error
		if err == nil {
			continue
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			slog.Warn("lookup diagram_set_version failed", "diagram_set_id", id, "error", err)
			continue
		}

		var ds models.DiagramSet
		if err := db.Where("id = ?", id).First(&ds).Error; err != nil {
			slog.Warn("load diagram_set for v1 backfill failed", "id", id, "error", err)
			continue
		}

		v1 := models.DiagramSetVersion{
			DiagramSetID:    id,
			VersionNo:       1,
			Title:           "v1 — 初始版本",
			TemplateBody:    ds.Source,
			ContentSchema:   "{}",
			ThemeConfig:     "{}",
			ValidationRules: "{}",
			IsDefault:       true,
		}
		if err := db.Create(&v1).Error; err != nil {
			slog.Warn("insert diagram_set_version v1 failed", "diagram_set_id", id, "error", err)
			continue
		}

		if ds.LatestVersionNo < 1 {
			db.Model(&ds).Update("latest_version_no", 1)
		}
		created++
	}

	if created > 0 {
		slog.Info("Backfilled diagram_set_versions v1", "count", created, "total", len(ids))
	}
	return nil
}
