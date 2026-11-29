//go:build integration

package integration

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	appdatabase "github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/migrate"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"

	"gorm.io/gorm"
)

// Exercise a configured vector width independently of the deployed stack.
const testEmbeddingDimensions = 1536

func TestMigration_RealSchemaChain(t *testing.T) {
	testutil.RequireTestStack(t)

	db := connectMigrationTestDB(t)
	migrations := migrate.AllMigrations(migrate.RegistryOptions{
		DiagramEmbeddingDimensions: testEmbeddingDimensions,
		LegacyMemoryBasePath:       t.TempDir(),
	})
	runner := migrate.NewRunner(db, migrations)

	if err := runner.Run(context.Background()); err != nil {
		t.Fatalf("first production schema chain run failed: %v", err)
	}
	if err := runner.Run(context.Background()); err != nil {
		t.Fatalf("second production schema chain run failed; schema chain is not idempotent: %v", err)
	}

	var applied int64
	if err := db.Table("schema_migrations").Count(&applied).Error; err != nil || applied != int64(len(migrations)) {
		t.Fatalf("migration ledger has %d rows, want %d (error %v)", applied, len(migrations), err)
	}
	assertExtensionsAvailable(t, db, "vector", "ltree")
	assertProductionTablesExist(t, db)
	assertIndexExists(t, db, "idx_project_space_items_path_ltree")
	assertIndexExists(t, db, "idx_project_space_blobs_pending")
	assertIndexExists(t, db, "idx_project_space_blobs_reclaim")
	assertVectorDimension(t, db, "diagram_embeddings", "vector", testEmbeddingDimensions)
}

func connectMigrationTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	cfg := config.DatabaseConfig{
		Host:     testutil.Env("TEST_DB_HOST", "localhost"),
		Port:     testutil.EnvInt("TEST_DB_PORT", 15432),
		User:     testutil.Env("TEST_DB_USER", "postgres"),
		Password: testutil.Env("TEST_DB_PASSWORD", "postgres"),
		DBName:   testutil.Env("TEST_DB_NAME", "codescalpel"),
		SSLMode:  testutil.Env("TEST_DB_SSLMODE", "disable"),
	}
	if cfg.Port == 5433 {
		t.Fatalf("refusing to connect to main-stack Postgres port 5433; use TEST_DB_PORT=15432 for the disposable integration stack")
	}

	open := func(cfg config.DatabaseConfig) *gorm.DB {
		db, err := appdatabase.Connect(cfg)
		if err != nil {
			t.Fatalf("connect test Postgres: %v", err)
		}
		pool, err := db.DB()
		if err != nil {
			t.Fatalf("get test connection pool: %v", err)
		}
		t.Cleanup(func() { _ = pool.Close() })
		return db
	}
	admin := open(cfg)
	// A full integration stack may already have migrated its application database.
	// Replaying in our own database also permits running the test more than once.
	name := fmt.Sprintf("scalpel_migration_%d", time.Now().UnixNano())
	if err := admin.Exec("CREATE DATABASE " + name).Error; err != nil {
		t.Fatalf("create migration test database: %v", err)
	}
	t.Cleanup(func() {
		if err := admin.Exec("DROP DATABASE " + name).Error; err != nil {
			t.Errorf("drop migration test database: %v", err)
		}
	})
	cfg.DBName = name
	return open(cfg)
}

func productionSchemaModels() []any {
	return []any{
		&models.User{},
		&models.Project{},
		&models.Job{},
		&models.GraphInsightSnapshot{},
		&models.DiagramSetCategory{},
		&models.GenerationRun{},
		&models.GenerationContextItem{},
		&models.GenerationArtifact{},
		&models.GenerationFeedback{},
		&models.ProfileUpload{},
		&models.Skill{},
		&models.AgentSession{},
		&models.AgentStep{},
		&models.AgentTraceEvent{},
		&models.AgentTraceEdge{},
		&models.DLPScanRun{},
		&models.DLPFinding{},
		&models.DocumentCollection{},
		&models.Document{},
		&models.Paradigm{},
		&models.ParadigmVersion{},
		&models.DocumentRevision{},
		&models.DocumentChangeProposal{},
		&models.DocumentCollaborator{},
		&models.DocumentCommentThread{},
		&models.DocumentComment{},
		&models.DocCreationPlan{},
		&models.DocCreationPreset{},
		&models.DocWebSearchRun{},
		&models.DocWebSnapshot{},
		&models.TagMetadata{},
		&models.GraphBookmark{},
		&models.CodeAnnotation{},
		&models.ProjectSpaceItem{},
		&models.ProjectSpaceRevision{},
		&models.ProjectSpaceProfileGroup{},
		&models.ProjectSpaceProfileJob{},
		&models.ProjectSpaceBlob{},
		&models.ProjectSpaceCollabDoc{},
		&models.DiagramSet{},
		&models.DiagramTag{},
		&models.DiagramEmbedding{},
		&models.DiagramIndexJob{},
		&models.DiagramSetVersion{},
		&models.DiagramSetExtraction{},
		&models.CodesetDiagramSet{},
		&models.StudioLabel{},
		&models.LabelDiagramSet{},
		&models.LabelDocument{},
	}
}

func assertProductionTablesExist(t *testing.T, db *gorm.DB) {
	t.Helper()

	for _, model := range productionSchemaModels() {
		if !db.Migrator().HasTable(model) {
			t.Fatalf("production schema table missing for model %T", model)
		}
	}
}

func assertExtensionsAvailable(t *testing.T, db *gorm.DB, names ...string) {
	t.Helper()

	for _, name := range names {
		var ok bool
		if err := db.Raw("SELECT to_regtype(?) IS NOT NULL", name).Scan(&ok).Error; err != nil {
			t.Fatalf("check extension type %q: %v", name, err)
		}
		if !ok {
			t.Fatalf("Postgres type %q is unavailable; extension is not installed in this database", name)
		}

		var count int64
		if err := db.Raw("SELECT count(*) FROM pg_extension WHERE extname = ?", name).Scan(&count).Error; err != nil {
			t.Fatalf("check extension %q: %v", name, err)
		}
		if count != 1 {
			t.Fatalf("extension %q installed count = %d, want 1", name, count)
		}
	}
}

func assertIndexExists(t *testing.T, db *gorm.DB, name string) {
	t.Helper()

	var count int64
	if err := db.Raw("SELECT count(*) FROM pg_indexes WHERE schemaname = current_schema() AND indexname = ?", name).Scan(&count).Error; err != nil {
		t.Fatalf("check index %q: %v", name, err)
	}
	if count != 1 {
		t.Fatalf("index %q count = %d, want 1", name, count)
	}
}

func assertVectorDimension(t *testing.T, db *gorm.DB, table, column string, want int) {
	t.Helper()

	got, err := vectorDimension(db, table, column)
	if err != nil {
		t.Fatalf("read vector dimension for %s.%s: %v", table, column, err)
	}
	if got != want {
		t.Fatalf("%s.%s vector dimension = %d, want %d", table, column, got, want)
	}
}

func vectorDimension(db *gorm.DB, table, column string) (int, error) {
	var dim int
	if err := db.Raw(`
		SELECT COALESCE(atttypmod, -1)
		FROM pg_attribute
		WHERE attrelid = ?::regclass AND attname = ? AND NOT attisdropped
	`, table, column).Scan(&dim).Error; err != nil {
		return 0, fmt.Errorf("read %s.%s typmod: %w", table, column, err)
	}
	return dim, nil
}
