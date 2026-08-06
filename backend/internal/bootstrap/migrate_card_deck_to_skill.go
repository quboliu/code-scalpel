package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// MigrateCardDeckToSkill renames the legacy card_decks domain to the unified
// `skills` model (task 202605200632-unify-skill-set). The "card deck" concept
// was merged with the builtin Go strategies, the file-based SkillDefinitions
// and the document-extraction workflows into a single `skills` table.
//
// Must run BEFORE AutoMigrate so GORM matches the renamed Skill / AgentSession
// models. Idempotent: the table rename uses IF EXISTS; column renames are
// guarded by an information_schema existence check, since PostgreSQL has no
// RENAME COLUMN IF EXISTS. The new target_type / config columns are added by
// AutoMigrate itself and need no statement here.
func MigrateCardDeckToSkill(db *gorm.DB) error {
	// 1. card_decks → skills
	if err := db.Exec("ALTER TABLE IF EXISTS card_decks RENAME TO skills").Error; err != nil {
		return err
	}

	// 2. skills.synthesis_prompt → skills.prompt
	if err := renameColumnIfExists(db, "skills", "synthesis_prompt", "prompt"); err != nil {
		return err
	}

	// 3. agent_sessions.card_deck_id → agent_sessions.skill_id
	if err := renameColumnIfExists(db, "agent_sessions", "card_deck_id", "skill_id"); err != nil {
		return err
	}

	// 4. Tidy GORM-generated index names. Best-effort: IF EXISTS makes both
	//    re-runs and fresh databases safe, and a stale name only leaves a
	//    harmless duplicate index that AutoMigrate would otherwise recreate.
	for _, stmt := range []string{
		"ALTER INDEX IF EXISTS idx_card_decks_slug RENAME TO idx_skills_slug",
		"ALTER INDEX IF EXISTS idx_card_decks_category RENAME TO idx_skills_category",
		"ALTER INDEX IF EXISTS idx_card_decks_visibility RENAME TO idx_skills_visibility",
		"ALTER INDEX IF EXISTS idx_card_decks_status RENAME TO idx_skills_status",
		"ALTER INDEX IF EXISTS idx_agent_sessions_card_deck_id RENAME TO idx_agent_sessions_skill_id",
	} {
		if err := db.Exec(stmt).Error; err != nil {
			slog.Warn("MigrateCardDeckToSkill: index rename skipped", "stmt", stmt, "error", err)
		}
	}

	slog.Info("MigrateCardDeckToSkill: card_decks → skills (idempotent)")
	return nil
}

// renameColumnIfExists renames a column only when the old column is present,
// making the operation safe to re-run and safe on fresh databases.
func renameColumnIfExists(db *gorm.DB, table, oldCol, newCol string) error {
	var n int64
	if err := db.Raw(
		`SELECT count(*) FROM information_schema.columns
		 WHERE table_name = ? AND column_name = ?`, table, oldCol,
	).Scan(&n).Error; err != nil {
		return err
	}
	if n == 0 {
		return nil // already renamed, or table absent on a fresh database
	}
	return db.Exec("ALTER TABLE " + table + " RENAME COLUMN " + oldCol + " TO " + newCol).Error
}
