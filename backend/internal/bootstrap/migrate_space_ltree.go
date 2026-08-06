package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// EnsureLtreeExtension installs the PostgreSQL ltree extension if absent.
// MUST run BEFORE AutoMigrate so that GORM-driven schema sees the type
// available when the bootstrap layer (below) installs the GIST index.
//
// task 202605240923-space-storage-m1-foundations (T1).
func EnsureLtreeExtension(db *gorm.DB) error {
	if err := db.Exec(`CREATE EXTENSION IF NOT EXISTS ltree`).Error; err != nil {
		return err
	}
	slog.Info("EnsureLtreeExtension: ltree extension ready")
	return nil
}

// MigrateSpaceLtreeIndex installs the GIST index on
// project_space_items(project_id, path_ltree) so that subtree queries
// (`WHERE path_ltree <@ ?`) hit an index instead of a sequential scan.
// path_ltree is stored as text in GORM but cast to ltree on the index.
//
// Runs AFTER AutoMigrate (the column must already exist).
//
// task 202605240923-space-storage-m1-foundations (T1).
func MigrateSpaceLtreeIndex(db *gorm.DB) error {
	stmts := []string{
		// Cast the text column to ltree only inside the index expression so the
		// GORM column type stays compatible with `string`.
		`CREATE INDEX IF NOT EXISTS idx_project_space_items_path_ltree
		 ON project_space_items USING GIST ((path_ltree::ltree))
		 WHERE path_ltree IS NOT NULL AND deleted_at IS NULL`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateSpaceLtreeIndex: GIST index ready")
	return nil
}

// MigrateSpaceBlobStatePartialIndex installs the partial index that the orphan
// garbage collector scans to find pending blobs older than the cutoff (and to
// find committed blobs whose ref_count fell to 0). Partial because GORM cannot
// express WHERE clauses on tags directly.
//
// task 202605240923-space-storage-m1-foundations (T1).
func MigrateSpaceBlobStatePartialIndex(db *gorm.DB) error {
	stmts := []string{
		// Orphan candidate scan: pending blobs.
		`CREATE INDEX IF NOT EXISTS idx_project_space_blobs_pending
		 ON project_space_blobs (created_at)
		 WHERE object_state = 'pending'`,
		// Reclaimable blobs: committed with ref_count = 0.
		`CREATE INDEX IF NOT EXISTS idx_project_space_blobs_reclaim
		 ON project_space_blobs (committed_at)
		 WHERE object_state = 'committed' AND ref_count = 0`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateSpaceBlobStatePartialIndex: partial indexes ready")
	return nil
}
