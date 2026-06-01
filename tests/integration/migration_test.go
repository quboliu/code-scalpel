//go:build integration

// Postgres schema source audit:
//
// Production server startup does not run internal/database/migrations/*.sql.
// The real Postgres schema chain is cmd/server/main.go -> database.Connect ->
// pre-AutoMigrate bootstrap migrations -> GORM AutoMigrate over internal/models
// -> post-AutoMigrate bootstrap migrations -> vector dimension alignment.
//
// rg audit for internal/database/migrations/v1.1_fingerprints.sql and
// internal/database/migrations/v1.1_benchmark_runs.sql found no Go runner,
// embed, import, or server startup call site. References are documentation,
// scripts, or tests. They are orphan migration files today. Because their
// tables are still referenced by worker/perf paths, the safe product decision
// is to wire them into an explicit production migration path or move their
// schema into the Go migration chain; do not let this test execute them
// implicitly, and do not delete them until those consumers are retired.
package integration

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	appdatabase "github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"

	"gorm.io/gorm"
)

// testEmbeddingDimensions 仅用于验证 vector 维度对齐逻辑能把 diagram_embeddings.vector
// 列改成目标宽度（align 后 assert 同值，自洽）。取值等于 config 默认（EMBEDDING_DIMENSIONS
// envDefault 1536）。注意：生产实际宽度由 cfg.Embedding.Dimensions 决定，不同部署可能不同
// （例如 Draw V3 钉为 1024）；本测试不断言「生产维度就是 1536」，只断言对齐逻辑有效。
const testEmbeddingDimensions = 1536

func TestMigration_RealSchemaChain(t *testing.T) {
	testutil.RequireTestStack(t)

	db := connectMigrationTestDB(t)

	if err := runProductionPostgresSchemaChain(db); err != nil {
		t.Fatalf("first production schema chain run failed: %v", err)
	}
	if err := runProductionPostgresSchemaChain(db); err != nil {
		t.Fatalf("second production schema chain run failed; schema chain is not idempotent: %v", err)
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

	db, err := appdatabase.Connect(cfg)
	if err != nil {
		t.Fatalf("connect test Postgres failed: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql.DB failed: %v", err)
	}
	t.Cleanup(func() {
		_ = sqlDB.Close()
	})

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		t.Fatalf("ping test Postgres failed: %v", err)
	}

	return db
}

func runProductionPostgresSchemaChain(db *gorm.DB) error {
	if err := db.Exec("DROP INDEX IF EXISTS idx_document_collections_slug").Error; err != nil {
		return fmt.Errorf("drop legacy document_collections.slug index: %w", err)
	}
	if err := db.Exec("CREATE EXTENSION IF NOT EXISTS vector").Error; err != nil {
		return fmt.Errorf("create pgvector extension: %w", err)
	}
	if err := bootstrap.EnsureLtreeExtension(db); err != nil {
		return fmt.Errorf("ensure ltree extension: %w", err)
	}
	if err := bootstrap.RenameBlobETagColumn(db); err != nil {
		return fmt.Errorf("rename blob object_etag column: %w", err)
	}
	if err := bootstrap.MigrateTemplateColumnsToDiagramSet(db); err != nil {
		return fmt.Errorf("migrate template columns to diagram_set columns: %w", err)
	}
	if err := bootstrap.RenameTemplateCategoriesTable(db); err != nil {
		return fmt.Errorf("rename template_categories table: %w", err)
	}
	if err := bootstrap.MigrateCardDeckToSkill(db); err != nil {
		return fmt.Errorf("migrate card_decks to skills: %w", err)
	}
	if err := db.AutoMigrate(productionSchemaModels()...); err != nil {
		return fmt.Errorf("gorm automigrate production models: %w", err)
	}
	if err := bootstrap.MigrateDiagramSetPublishedVersion(db); err != nil {
		return fmt.Errorf("migrate diagram set published version: %w", err)
	}
	if err := bootstrap.MigrateDocumentPublishedRevision(db); err != nil {
		return fmt.Errorf("migrate document published revision: %w", err)
	}
	if err := bootstrap.MigrateStudioLabels(db); err != nil {
		return fmt.Errorf("migrate studio labels: %w", err)
	}
	if err := bootstrap.MigrateProfileCardJobs(db); err != nil {
		return fmt.Errorf("migrate profile card jobs: %w", err)
	}
	if err := bootstrap.MigrateSpaceItemPathIndex(db); err != nil {
		return fmt.Errorf("migrate project space item path index: %w", err)
	}
	if err := bootstrap.MigrateSpaceLtreeIndex(db); err != nil {
		return fmt.Errorf("migrate project space ltree index: %w", err)
	}
	if err := bootstrap.MigrateSpaceBlobStatePartialIndex(db); err != nil {
		return fmt.Errorf("migrate project space blob state indexes: %w", err)
	}
	if err := bootstrap.DropLegacyTemplateTables(db); err != nil {
		return fmt.Errorf("drop legacy template tables: %w", err)
	}
	if err := ensureVectorDimForMigrationTest(db, "diagram_embeddings", "vector", testEmbeddingDimensions); err != nil {
		return fmt.Errorf("align vector dimension: %w", err)
	}
	return nil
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
		&models.AdvisorConversation{},
		&models.AdvisorMessage{},
		&models.DocumentCollection{},
		&models.Document{},
		&models.DocumentTemplate{},
		&models.DocumentTemplateVersion{},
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

func ensureVectorDimForMigrationTest(db *gorm.DB, table, column string, want int) error {
	cur, err := vectorDimension(db, table, column)
	if err != nil {
		return err
	}
	if cur == want {
		return nil
	}

	var rows int64
	if err := db.Table(table).Count(&rows).Error; err != nil {
		return fmt.Errorf("count rows in %s: %w", table, err)
	}
	if rows > 0 {
		return fmt.Errorf(
			"vector dim mismatch in %s.%s (current=%d, want=%d) but table has %d rows; refusing to ALTER",
			table, column, cur, want, rows,
		)
	}

	sql := fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s TYPE vector(%d)", table, column, want)
	if err := db.Exec(sql).Error; err != nil {
		return fmt.Errorf("alter %s.%s to vector(%d): %w", table, column, want, err)
	}
	return nil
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
