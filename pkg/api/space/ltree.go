package space

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// itemIDLabel converts an item UUID into a PostgreSQL ltree label.
//
// ltree labels are restricted to [A-Za-z0-9_], so dashes are stripped. The
// resulting label is also prefixed with "i" because ltree labels cannot
// start with a digit (sometimes — pg ltree is lenient in pg16 but safer
// to be explicit so the format stays valid across upgrades).
//
// task 202605240923-m1-T6.
func itemIDLabel(id uuid.UUID) string {
	return "i" + strings.ReplaceAll(id.String(), "-", "")
}

// composeLtree returns the ltree path for an item given its parent's ltree
// path. parentLtree == "" means the item is a project-root child.
func composeLtree(parentLtree string, id uuid.UUID) string {
	label := itemIDLabel(id)
	if parentLtree == "" {
		return label
	}
	return parentLtree + "." + label
}

// updateItemLtree resolves the item's parent ltree from the DB (using
// ParentID) and writes the computed path_ltree back. Idempotent — calling
// it twice for the same item is a no-op.
//
// Falls back to root ("") when ParentID is nil or the parent row has no
// path_ltree set yet (mid-backfill state).
func updateItemLtree(ctx context.Context, tx *gorm.DB, item *models.ProjectSpaceItem) error {
	var parentLtree string
	if item.ParentID != nil {
		var parent models.ProjectSpaceItem
		if err := tx.WithContext(ctx).
			Select("path_ltree").
			Where("id = ?", *item.ParentID).
			First(&parent).Error; err == nil {
			parentLtree = parent.PathLtree
		}
	}
	newLtree := composeLtree(parentLtree, item.ID)
	if newLtree == item.PathLtree {
		return nil
	}
	if err := tx.WithContext(ctx).
		Model(&models.ProjectSpaceItem{}).
		Where("id = ?", item.ID).
		Update("path_ltree", newLtree).Error; err != nil {
		return err
	}
	item.PathLtree = newLtree
	return nil
}

// rewriteSubtreeLtree retargets an entire subtree's path_ltree column to
// land under a new parent ltree, preserving the relative shape. Used by
// RenameItem when the move crosses a parent boundary.
//
// Algorithm: for each item under oldLtree, compute
//
//	newPathLtree = newLtree || subpath(path_ltree, oldDepth - 1)
//
// in one SQL statement so we don't ship the whole subtree to Go.
// (ltree's `subpath(p, offset)` slices from offset to end; nlevel returns
// the depth.)
func rewriteSubtreeLtree(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, oldLtree, newLtree string) error {
	if oldLtree == "" || newLtree == "" {
		return nil
	}
	stmt := `
		UPDATE project_space_items
		SET path_ltree = (?::text || '.' || subpath(path_ltree::ltree, nlevel(?::ltree))::text)
		WHERE project_id = ?
		  AND deleted_at IS NULL
		  AND path_ltree IS NOT NULL
		  AND path_ltree::ltree <@ ?::ltree
		  AND path_ltree <> ?
	`
	if err := tx.WithContext(ctx).
		Exec(stmt, newLtree, oldLtree, projectID, oldLtree, oldLtree).Error; err != nil {
		return err
	}
	// Also update the moved root itself.
	return tx.WithContext(ctx).
		Model(&models.ProjectSpaceItem{}).
		Where("project_id = ? AND path_ltree = ?", projectID, oldLtree).
		Update("path_ltree", newLtree).Error
}
