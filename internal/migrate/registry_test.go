package migrate

import (
	"reflect"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestAutoMigrateModelsIncludesParadigmBilinkTables(t *testing.T) {
	want := map[reflect.Type]int{
		reflect.TypeOf(&models.Paradigm{}):          0,
		reflect.TypeOf(&models.ParadigmVersion{}):   0,
		reflect.TypeOf(&models.ParadigmAssetLink{}): 0,
	}
	for _, model := range autoMigrateModels() {
		if _, ok := want[reflect.TypeOf(model)]; ok {
			want[reflect.TypeOf(model)]++
		}
	}
	for modelType, count := range want {
		if count != 1 {
			t.Fatalf("autoMigrateModels contains %v %d times, want exactly once", modelType, count)
		}
	}
}

func TestParadigmBilinkMigrationRegisteredAfterExistingChain(t *testing.T) {
	migrations := AllMigrations(RegistryOptions{})
	if len(migrations) == 0 {
		t.Fatal("AllMigrations returned empty")
	}
	if got := migrations[len(migrations)-1].ID; got != "0134_paradigm_bilink_tables" {
		t.Fatalf("last migration = %q, want 0134_paradigm_bilink_tables", got)
	}
}

func TestParadigmBilinkMigrationIdempotent(t *testing.T) {
	db := newTestDB(t)
	// SQLite 不支持 Postgres 的 DEFAULT gen_random_uuid() 建表语法。先建立仅含
	// UUID 主键的存量表，再让同一个 helper 幂等补齐列与索引；全新
	// Postgres 从零回放仍由 replay_integration_test.go 的 fail-closed 测试覆盖。
	for _, statement := range []string{
		"CREATE TABLE paradigms (id uuid PRIMARY KEY)",
		"CREATE TABLE paradigm_versions (id uuid PRIMARY KEY)",
		"CREATE TABLE paradigm_asset_links (id uuid PRIMARY KEY)",
	} {
		if err := db.Exec(statement).Error; err != nil {
			t.Fatalf("prepare sqlite table: %v", err)
		}
	}
	for run := 1; run <= 2; run++ {
		if err := runParadigmBilinkMigrate(db); err != nil {
			t.Fatalf("runParadigmBilinkMigrate run %d: %v", run, err)
		}
	}

	for _, table := range []string{"paradigms", "paradigm_versions", "paradigm_asset_links"} {
		if !db.Migrator().HasTable(table) {
			t.Fatalf("table %q missing", table)
		}
	}
	for _, index := range []string{
		"uq_paradigm_asset_links_identity",
		"idx_paradigm_asset_links_asset",
		"idx_paradigm_asset_links_paradigm",
	} {
		if !db.Migrator().HasIndex(&models.ParadigmAssetLink{}, index) {
			t.Fatalf("index %q missing", index)
		}
	}
}
