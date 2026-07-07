package space

import (
	"context"
	"strings"

	"github.com/google/uuid"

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
func updateItemLtree(ctx context.Context, tx Repository, item *models.ProjectSpaceItem) error {
	var parentLtree string
	if item.ParentID != nil {
		if parent, err := tx.FindItemPathLtreeByID(ctx, *item.ParentID); err == nil {
			parentLtree = parent.PathLtree
		}
	}
	newLtree := composeLtree(parentLtree, item.ID)
	if newLtree == item.PathLtree {
		return nil
	}
	if err := tx.UpdateItemByID(ctx, item.ID, map[string]any{"path_ltree": newLtree}); err != nil {
		return err
	}
	item.PathLtree = newLtree
	return nil
}
