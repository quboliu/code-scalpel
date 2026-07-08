package testschema

import (
	"testing"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// RequireSQLiteProjectTable creates the Project table shape used by SQLite
// unit tests that persist models.Project rows without replaying Postgres
// migrations. Keep Project schema knowledge behind this helper instead of
// scattering CREATE TABLE projects across tests.
func RequireSQLiteProjectTable(t testing.TB, db *gorm.DB) {
	t.Helper()
	if err := db.Exec(`
		CREATE TABLE IF NOT EXISTS projects (
			id uuid PRIMARY KEY,
			owner_id uuid NOT NULL,
			name text NOT NULL,
			description text,
			visibility text NOT NULL DEFAULT 'private',
			source_type text NOT NULL,
			source_url text,
			language text,
			latest_successful_run_id uuid,
			latest_successful_completed_at datetime,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)
	`).Error; err != nil {
		t.Fatalf("create sqlite projects schema: %v", err)
	}
	RequireProjectColumns(t, db)
}

func RequireProjectColumns(t testing.TB, db *gorm.DB) {
	t.Helper()
	for _, column := range []string{
		"latest_successful_run_id",
		"latest_successful_completed_at",
	} {
		if !db.Migrator().HasColumn(&models.Project{}, column) {
			t.Fatalf("sqlite projects schema missing column %q", column)
		}
	}
}
