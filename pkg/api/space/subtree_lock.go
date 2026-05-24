package space

// validateNoCycle returns ErrInvalidPath if newParentLtree would land
// inside oldLtree (i.e. moving a directory underneath itself). The
// physical-ID ltree makes this a string-prefix check.
//
// Pre-backfill rows (oldLtree == "") fall back to the legacy isSubPath
// check the API layer already performs against the path strings.
//
// task 202605240923-m1-T7. Companion to RenameItem's existing
// isSubPath(fromPath, toPath) guard — once backfill populates path_ltree
// for every row, that string-prefix check becomes redundant and this
// ltree-based variant becomes the source of truth.
func validateNoCycle(oldLtree, newParentLtree string) error {
	if oldLtree == "" {
		return nil
	}
	if newParentLtree == oldLtree {
		return ErrInvalidPath
	}
	if len(newParentLtree) > len(oldLtree) &&
		newParentLtree[:len(oldLtree)] == oldLtree &&
		newParentLtree[len(oldLtree)] == '.' {
		return ErrInvalidPath
	}
	return nil
}
