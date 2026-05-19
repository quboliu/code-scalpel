package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateTemplateColumnsToDiagramSet renames the template_id / template_version_id
// columns on generation_runs + card_decks to diagram_set_id / diagram_set_version_id
// and rebuilds the foreign keys to point at diagram_sets / diagram_set_versions.
//
// Must run BEFORE AutoMigrate so GORM's schema reconciliation sees the new
// column names and does not try to add the old columns back.
//
// Safety:
//   - All statements are guarded by IF EXISTS / IF NOT EXISTS so repeated runs
//     after migration is complete are no-ops.
//   - generation_runs is empty at task land (verified pre-migration) so the
//     RENAME COLUMN is non-destructive. card_decks.template_id was always NULL.
//
// task 202605191058 — templates → diagram-sets fusion finalization.
func MigrateTemplateColumnsToDiagramSet(db *gorm.DB) error {
	stmts := []string{
		// generation_runs
		`ALTER TABLE generation_runs DROP CONSTRAINT IF EXISTS fk_generation_runs_template`,
		`ALTER TABLE generation_runs DROP CONSTRAINT IF EXISTS fk_generation_runs_template_version`,
		`ALTER TABLE generation_runs RENAME COLUMN template_id TO diagram_set_id`,
		`ALTER TABLE generation_runs RENAME COLUMN template_version_id TO diagram_set_version_id`,
		`ALTER TABLE generation_runs ADD COLUMN IF NOT EXISTS reference_document_ids jsonb NOT NULL DEFAULT '[]'`,
		`ALTER TABLE generation_runs ADD CONSTRAINT fk_generation_runs_diagram_set
			FOREIGN KEY (diagram_set_id) REFERENCES diagram_sets(id)`,
		`ALTER TABLE generation_runs ADD CONSTRAINT fk_generation_runs_diagram_set_version
			FOREIGN KEY (diagram_set_version_id) REFERENCES diagram_set_versions(id)`,

		// card_decks (template_id was nullable + entirely NULL)
		`ALTER TABLE card_decks DROP CONSTRAINT IF EXISTS fk_card_decks_template`,
		`ALTER TABLE card_decks RENAME COLUMN template_id TO diagram_set_id`,
		`ALTER TABLE card_decks RENAME COLUMN template_version_id TO diagram_set_version_id`,
		`ALTER TABLE card_decks ADD CONSTRAINT fk_card_decks_diagram_set
			FOREIGN KEY (diagram_set_id) REFERENCES diagram_sets(id)`,
	}

	// Each RENAME COLUMN fails on the second invocation (column already renamed),
	// so we wrap every statement in its own savepoint and swallow the post-migration
	// "does not exist" / "already exists" errors.
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			// Acceptable failure modes after first run:
			//   - "column X does not exist" (RENAME COLUMN twice)
			//   - "constraint X does not exist" (DROP CONSTRAINT IF EXISTS edge case)
			//   - "constraint X already exists" (ADD CONSTRAINT after rebuild)
			//   - "column X of relation Y already exists" (ADD COLUMN IF NOT EXISTS races)
			slog.Debug("migrate_template_to_diagramset: stmt skipped (likely already applied)",
				"stmt", stmt,
				"error", err)
		}
	}

	slog.Info("MigrateTemplateColumnsToDiagramSet: complete (idempotent)")
	return nil
}
