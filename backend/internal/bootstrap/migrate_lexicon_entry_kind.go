package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateLexiconEntryKind installs the concept/symbol discriminator and moves
// the stable unique index to include it. It is safe before AutoMigrate: first
// deploys without lexicon_terms simply no-op until the model creates the table.
func MigrateLexiconEntryKind(db *gorm.DB) error {
	if db == nil {
		return nil
	}
	statements := []string{
		`DO $$
BEGIN
	IF to_regclass('public.lexicon_terms') IS NOT NULL THEN
		ALTER TABLE lexicon_terms ADD COLUMN IF NOT EXISTS entry_kind varchar(16) NOT NULL DEFAULT 'concept';
		DROP INDEX IF EXISTS uq_lexicon_terms_stable;
		CREATE UNIQUE INDEX IF NOT EXISTS uq_lexicon_terms_stable ON lexicon_terms(project_id, entry_kind, scope, scope_ref, term);
	END IF;
END $$`,
	}
	for _, stmt := range statements {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	slog.Info("MigrateLexiconEntryKind: entry_kind column and stable index ready")
	return nil
}
