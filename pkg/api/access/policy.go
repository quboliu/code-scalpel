// Package access centralizes the owner-scoped + visibility read/mutate authorization
// predicate that asset services (project, diagram paradigm, …) each hand-rolled.
//
// It is the code-layer consolidation of ADR 0013's ownership/visibility model: the
// rules live in one auditable place, while each asset's storage shape is mapped in
// by the caller (its visibility enum value differs — project uses "public", diagram
// paradigm uses "system"). It deliberately does NOT unify the underlying data model
// (that is ADR 0013's P-level Phase 3+ work); it consolidates the *predicate*.
//
// Task 202606090211-asset-access-policy-slice1 (architecture candidate #3, slice 1).
package access

import (
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// CanRead reports whether actor may read an asset owned by owner (nil = platform
// owned) whose "publicly readable" flag is shared. Mirrors the ubiquitous
// "owner OR public/system" check.
//
//	owner != nil && *owner == actor   → owner can always read
//	shared                            → anyone can read a public/system asset
func CanRead(actor uuid.UUID, owner *uuid.UUID, shared bool) bool {
	if owner != nil && *owner == actor {
		return true
	}
	return shared
}

// CanMutate reports whether actor may mutate the asset: owner only. A platform/
// system asset (owner == nil) is never user-mutable.
func CanMutate(actor uuid.UUID, owner *uuid.UUID) bool {
	return owner != nil && *owner == actor
}

// VisibleClause builds the GORM WHERE fragment for "list what actor may see":
// the actor's own assets plus any whose visibility column matches one of
// sharedValues. With no sharedValues it is owner-only.
//
// Assumes the asset table uses columns owner_id + visibility (the shared shape
// across project / diagram paradigm / skill / …). Two-level-ownership assets
// (e.g. doc collections: created_by + collection.owner_id) are a later slice.
//
//	VisibleClause(actor, "public")            → "owner_id = ? OR visibility IN ?"
//	VisibleClause(actor)                      → "owner_id = ?"
func VisibleClause(actor uuid.UUID, sharedValues ...any) (string, []any) {
	return VisibleClauseCol("", actor, sharedValues...)
}

// VisibleClauseCol is VisibleClause with a table/alias qualifier on both
// columns, for JOIN queries where bare owner_id / visibility would be
// ambiguous. An empty qualifier yields the unqualified form (identical to
// VisibleClause).
//
//	VisibleClauseCol("projects", actor, "public") → "projects.owner_id = ? OR projects.visibility IN ?"
//	VisibleClauseCol("t", actor, "system")        → "t.owner_id = ? OR t.visibility IN ?"
//	VisibleClauseCol("", actor)                    → "owner_id = ?"
func VisibleClauseCol(qualifier string, actor uuid.UUID, sharedValues ...any) (string, []any) {
	prefix := ""
	if qualifier != "" {
		prefix = qualifier + "."
	}
	if len(sharedValues) == 0 {
		return prefix + "owner_id = ?", []any{actor}
	}
	return prefix + "owner_id = ? OR " + prefix + "visibility IN ?", []any{actor, sharedValues}
}

// VisibleScope returns a GORM scope applying the owner-scoped visibility
// predicate, so call sites read `.Scopes(access.VisibleScope("projects", uid, "public"))`
// instead of hand-spreading (clause, args). qualifier prefixes the columns for
// JOIN queries ("" = unqualified).
func VisibleScope(qualifier string, actor uuid.UUID, sharedValues ...any) func(*gorm.DB) *gorm.DB {
	clause, args := VisibleClauseCol(qualifier, actor, sharedValues...)
	return func(db *gorm.DB) *gorm.DB {
		return db.Where(clause, args...)
	}
}
