package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

const (
	diagramSetVisibilityPrivate = "private"
	diagramSetVisibilityPublic  = "public"
	diagramSetOldPublishNoCol   = "published_version" + "_no"
)

func init() {
	Register(Step{
		Order: 4,
		Name:  "04-diagramset-visibility",
		Run:   stepDiagramSetVisibility,
	})
}

// stepDiagramSetVisibility implements ADR 0019 migration step 4:
// diagram_sets gets a first-class visibility column and a UUID published
// version pointer; source_kind remains only provenance, not visibility.
func stepDiagramSetVisibility(tx *gorm.DB) error {
	return migrateDiagramSetVisibility(tx, true)
}

func migrateDiagramSetVisibility(tx *gorm.DB, applyFinalDDL bool) error {
	hasOldPublishedNo := tx.Migrator().HasColumn("diagram_sets", diagramSetOldPublishNoCol)
	if !hasOldPublishedNo {
		return assertDiagramSetVisibilityConverged(tx)
	}

	beforeRows, err := CountRows(tx, "diagram_sets")
	if err != nil {
		return err
	}

	var beforePublicIDs []string
	if err := tx.Table("diagram_sets").
		Where(fmt.Sprintf("source_kind = ? OR %s IS NOT NULL", diagramSetOldPublishNoCol), "builtin").
		Pluck("id", &beforePublicIDs).Error; err != nil {
		return fmt.Errorf("snapshot public diagram_sets before migration: %w", err)
	}

	var beforePublishedNoCount int64
	if err := tx.Table("diagram_sets").
		Where(fmt.Sprintf("%s IS NOT NULL", diagramSetOldPublishNoCol)).
		Count(&beforePublishedNoCount).Error; err != nil {
		return fmt.Errorf("count diagram_sets old publish number before migration: %w", err)
	}

	if err := addColumnIfMissing(tx, "diagram_sets", "visibility", "varchar(16)"); err != nil {
		return err
	}
	if err := addColumnIfMissing(tx, "diagram_sets", "published_version_id", "uuid"); err != nil {
		return err
	}

	if err := tx.Exec(fmt.Sprintf(`
		UPDATE diagram_sets
		SET visibility = CASE
			WHEN source_kind = ? OR %[1]s IS NOT NULL THEN ?
			ELSE ?
		END
		WHERE visibility IS NULL OR visibility = ''
	`, diagramSetOldPublishNoCol), "builtin", diagramSetVisibilityPublic, diagramSetVisibilityPrivate).Error; err != nil {
		return fmt.Errorf("backfill diagram_sets.visibility: %w", err)
	}

	if err := tx.Exec(fmt.Sprintf(`
		UPDATE diagram_sets
		SET published_version_id = (
			SELECT dsv.id
			FROM diagram_set_versions dsv
			WHERE dsv.diagram_set_id = diagram_sets.id
				AND dsv.version_no = diagram_sets.%[1]s
			LIMIT 1
		)
		WHERE %[1]s IS NOT NULL
			AND published_version_id IS NULL
	`, diagramSetOldPublishNoCol)).Error; err != nil {
		return fmt.Errorf("backfill diagram_sets.published_version_id: %w", err)
	}

	if err := AssertRowCountUnchanged(tx, "diagram_sets", beforeRows); err != nil {
		return err
	}
	if err := AssertIDSetEqual(tx, "diagram_sets public set", beforePublicIDs,
		tx.Table("diagram_sets").Where("visibility = ?", diagramSetVisibilityPublic)); err != nil {
		return err
	}

	var afterPublishedIDCount int64
	if err := tx.Table("diagram_sets").
		Where("published_version_id IS NOT NULL").
		Count(&afterPublishedIDCount).Error; err != nil {
		return fmt.Errorf("count diagram_sets.published_version_id after migration: %w", err)
	}
	if afterPublishedIDCount != beforePublishedNoCount {
		return fmt.Errorf("assetcore: diagram_sets published pointer count changed: before_old_publish_number=%d after_published_version_id=%d",
			beforePublishedNoCount, afterPublishedIDCount)
	}

	if err := assertDiagramSetVisibilityConverged(tx); err != nil {
		return err
	}

	if !applyFinalDDL {
		return nil
	}

	if err := tx.Exec(fmt.Sprintf("ALTER TABLE diagram_sets DROP COLUMN IF EXISTS %s", diagramSetOldPublishNoCol)).Error; err != nil {
		return fmt.Errorf("drop diagram_sets old publish number column: %w", err)
	}
	if err := tx.Exec("ALTER TABLE diagram_sets ALTER COLUMN visibility SET NOT NULL").Error; err != nil {
		return fmt.Errorf("set NOT NULL on diagram_sets.visibility: %w", err)
	}
	return AssertRowCountUnchanged(tx, "diagram_sets", beforeRows)
}

func assertDiagramSetVisibilityConverged(tx *gorm.DB) error {
	if !tx.Migrator().HasColumn("diagram_sets", "visibility") {
		return fmt.Errorf("assetcore: diagram_sets.visibility missing")
	}
	if !tx.Migrator().HasColumn("diagram_sets", "published_version_id") {
		return fmt.Errorf("assetcore: diagram_sets.published_version_id missing")
	}

	var missingVisibility int64
	if err := tx.Table("diagram_sets").
		Where("visibility IS NULL OR visibility = ''").
		Count(&missingVisibility).Error; err != nil {
		return fmt.Errorf("count diagram_sets.visibility blanks: %w", err)
	}
	if missingVisibility != 0 {
		return fmt.Errorf("assetcore: diagram_sets still has %d rows with blank visibility after backfill", missingVisibility)
	}
	return nil
}
