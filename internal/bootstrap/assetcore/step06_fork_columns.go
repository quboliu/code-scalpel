package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

func init() {
	Register(Step{
		Order: 6,
		Name:  "06-fork-columns",
		Run:   stepForkColumns,
	})
}

const (
	oldDocumentForkIDCol        = "forked_from_" + "document_id"
	oldDocumentForkVersionIDCol = "forked_from_" + "revision_id"
	oldDiagramSetForkIDCol      = "forked_from_" + "diagram_set_id"
	oldDiagramTemplateForkIDCol = "forked_from_" + "template_id"
	oldRoutineForkIDCol         = "forked" + "_from"
)

func stepForkColumns(tx *gorm.DB) error {
	return migrateForkColumns(tx)
}

func migrateForkColumns(tx *gorm.DB) error {
	renames := []struct {
		table string
		old   string
		new   string
	}{
		{"documents", oldDocumentForkIDCol, "forked_from_id"},
		{"documents", oldDocumentForkVersionIDCol, "forked_from_version_id"},
		{"diagram_sets", oldDiagramSetForkIDCol, "forked_from_id"},
		{"diagram_templates", oldDiagramTemplateForkIDCol, "forked_from_id"},
		{"routines", "user_id", "owner_id"},
		{"routines", oldRoutineForkIDCol, "forked_from_id"},
	}
	for _, r := range renames {
		if err := renameColumnPreservingNonNullCount(tx, r.table, r.old, r.new); err != nil {
			return err
		}
	}
	if err := addColumnIfMissing(tx, "skills", "forked_from_id", "uuid"); err != nil {
		return err
	}
	if err := addColumnIfMissing(tx, "document_templates", "forked_from_id", "uuid"); err != nil {
		return err
	}
	for _, table := range []string{
		"documents", "diagram_sets", "diagram_templates", "routines", "skills", "document_templates",
	} {
		before, err := CountRows(tx, table)
		if err != nil {
			return err
		}
		if err := AssertRowCountUnchanged(tx, table, before); err != nil {
			return err
		}
	}
	return nil
}

func renameColumnPreservingNonNullCount(tx *gorm.DB, table, oldCol, newCol string) error {
	beforeRows, err := CountRows(tx, table)
	if err != nil {
		return err
	}
	hasOld := tx.Migrator().HasColumn(table, oldCol)
	hasNew := tx.Migrator().HasColumn(table, newCol)
	if !hasOld {
		if !hasNew {
			return fmt.Errorf("assetcore: %s has neither %s nor %s", table, oldCol, newCol)
		}
		return AssertRowCountUnchanged(tx, table, beforeRows)
	}

	beforeNonNull, err := countNonNull(tx, table, oldCol)
	if err != nil {
		return err
	}
	if hasNew {
		if err := tx.Exec(fmt.Sprintf(
			"UPDATE %s SET %s = %s WHERE %s IS NULL AND %s IS NOT NULL",
			table, newCol, oldCol, newCol, oldCol,
		)).Error; err != nil {
			return fmt.Errorf("backfill %s.%s from %s: %w", table, newCol, oldCol, err)
		}
		if err := tx.Exec(fmt.Sprintf("ALTER TABLE %s DROP COLUMN %s", table, oldCol)).Error; err != nil {
			return fmt.Errorf("drop %s.%s after fork column backfill: %w", table, oldCol, err)
		}
	} else {
		if err := tx.Exec(fmt.Sprintf("ALTER TABLE %s RENAME COLUMN %s TO %s", table, oldCol, newCol)).Error; err != nil {
			return fmt.Errorf("rename %s.%s to %s: %w", table, oldCol, newCol, err)
		}
	}

	if err := AssertRowCountUnchanged(tx, table, beforeRows); err != nil {
		return err
	}
	afterNonNull, err := countNonNull(tx, table, newCol)
	if err != nil {
		return err
	}
	if afterNonNull != beforeNonNull {
		return fmt.Errorf("assetcore: %s.%s non-null count changed after rename from %s: before=%d after=%d",
			table, newCol, oldCol, beforeNonNull, afterNonNull)
	}
	return nil
}

func countNonNull(tx *gorm.DB, table, column string) (int64, error) {
	var n int64
	if err := tx.Table(table).Where(column + " IS NOT NULL").Count(&n).Error; err != nil {
		return 0, fmt.Errorf("count non-null %s.%s: %w", table, column, err)
	}
	return n, nil
}
