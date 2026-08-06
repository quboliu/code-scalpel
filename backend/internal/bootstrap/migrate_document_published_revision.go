package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateDocumentPublishedRevision installs the FK/index for
// Document.PublishedRevisionID. AutoMigrate creates the nullable column from
// the model; the ADD COLUMN remains here so the migration is safe if bootstrap
// ordering changes later.
func MigrateDocumentPublishedRevision(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE documents ADD COLUMN IF NOT EXISTS published_revision_id uuid`,
		`CREATE INDEX IF NOT EXISTS idx_documents_published_revision
		 ON documents (published_revision_id)`,
		`ALTER TABLE documents DROP CONSTRAINT IF EXISTS fk_documents_published_revision`,
		`ALTER TABLE documents ADD CONSTRAINT fk_documents_published_revision
		 FOREIGN KEY (published_revision_id)
		 REFERENCES document_revisions(id)
		 ON UPDATE CASCADE
		 ON DELETE SET NULL`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateDocumentPublishedRevision: published revision FK ready")
	return nil
}
