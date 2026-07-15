//go:build integration

package migrate_test

import (
	"context"
	"os"
	"testing"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/migrate"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// TestFreshDBReplay 是 A1 的决定性验证：对一个全新 Postgres 跑完整 registry，
// 断言 ① 从零有序应用、ledger 行数 == 注册迁移数；② 二次跑全跳（幂等）；
// ③ 抽查关键表已建（AutoMigrate 与前后迁移都真跑了）。
//
// fail-closed：若 registry 顺序错位（某迁移先于依赖），全新 DB 会在此报真实错误。
// 受 CS_TEST_STACK 护栏保护，绝不误连主栈；连接串走 CS_A1_VERIFY_DSN。
func TestFreshDBReplay(t *testing.T) {
	if os.Getenv("CS_TEST_STACK") != "1" {
		t.Fatal("CS_TEST_STACK=1 required (fail-closed: refuse to run against non-test DB)")
	}
	dsn := os.Getenv("CS_A1_VERIFY_DSN")
	if dsn == "" {
		t.Fatal("CS_A1_VERIFY_DSN required")
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect fresh DB: %v", err)
	}

	// 用与生产 config 默认一致的选项：embedding 维度 1024（EMBEDDING_DIMENSIONS
	// envDefault），否则 vector(0) 会被 pgvector 拒（dimensions must be at least 1）。
	opts := migrate.RegistryOptions{
		DiagramEmbeddingDimensions: 1024,
		LegacyMemoryBasePath:       "/tmp/cs-a1-verify-memory",
	}
	migs := migrate.AllMigrations(opts)
	if len(migs) == 0 {
		t.Fatal("AllMigrations returned empty")
	}

	// 首跑：从零有序应用整链。
	if err := migrate.NewRunner(db, migs).Run(context.Background()); err != nil {
		t.Fatalf("first replay failed (fail-closed caught order/dependency issue): %v", err)
	}

	var ledgerCount int64
	if err := db.Table("schema_migrations").Count(&ledgerCount).Error; err != nil {
		t.Fatalf("count ledger: %v", err)
	}
	if int(ledgerCount) != len(migs) {
		t.Fatalf("ledger rows = %d, want %d (每个注册迁移都应记一行)", ledgerCount, len(migs))
	}

	// 抽查 sentinel 表：BEFORE 组产物、AutoMigrate 产物、ledger 本身。
	for _, table := range []string{
		"users",
		"projects",
		"jobs",
		"project_space_items",
		"paradigms",
		"paradigm_versions",
		"paradigm_asset_links",
		"paradigm_extraction_jobs",
		"schema_migrations",
	} {
		if !db.Migrator().HasTable(table) {
			t.Fatalf("expected table %q missing after replay", table)
		}
	}
	if !db.Migrator().HasIndex(&models.ParadigmExtractionJob{}, "uq_paradigm_extraction_jobs_active_asset") {
		t.Fatal("expected paradigm extraction active-job partial unique index missing after replay")
	}

	// 二次跑：全部已在 ledger，应全跳、无副作用、ledger 行数不变。
	if err := migrate.NewRunner(db, migs).Run(context.Background()); err != nil {
		t.Fatalf("second replay failed: %v", err)
	}
	var ledgerCount2 int64
	db.Table("schema_migrations").Count(&ledgerCount2)
	if ledgerCount2 != ledgerCount {
		t.Fatalf("ledger rows changed on second run: %d -> %d", ledgerCount, ledgerCount2)
	}

	t.Logf("A1 fresh-DB replay OK: %d migrations applied, idempotent on rerun", len(migs))
}
