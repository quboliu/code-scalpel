package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// RenameBlobETagColumn fixes a column-name mismatch introduced by GORM's
// snake_case converter: ProjectSpaceBlob.ObjectETag was first migrated as
// "object_e_tag" (GORM treats ETag as a word boundary), but the service
// layer writes via map[string]any{"object_etag": …}, which silently no-
// ops on a non-existent column.
//
// Idempotent: only renames if the bad column is still around AND the good
// one isn't. Safe to run multiple times. Discovered during the first end-
// to-end big-file upload (task 202605241104-space-storage-followups).
func RenameBlobETagColumn(db *gorm.DB) error {
	stmts := []string{
		`DO $$
		 BEGIN
		   IF EXISTS (
		     SELECT 1 FROM information_schema.columns
		     WHERE table_name = 'project_space_blobs' AND column_name = 'object_e_tag'
		   ) AND NOT EXISTS (
		     SELECT 1 FROM information_schema.columns
		     WHERE table_name = 'project_space_blobs' AND column_name = 'object_etag'
		   ) THEN
		     ALTER TABLE project_space_blobs RENAME COLUMN object_e_tag TO object_etag;
		   END IF;
		 END $$;`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("RenameBlobETagColumn: object_etag column ready")
	return nil
}
