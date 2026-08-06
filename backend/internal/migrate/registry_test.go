package migrate

import (
	"reflect"
	"testing"

	"github.com/google/uuid"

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

func TestAutoMigrateModelsIncludesParadigmExtractionJob(t *testing.T) {
	wantType := reflect.TypeOf(&models.ParadigmExtractionJob{})
	count := 0
	for _, model := range autoMigrateModels() {
		if reflect.TypeOf(model) == wantType {
			count++
		}
	}
	if count != 1 {
		t.Fatalf("autoMigrateModels contains %v %d times, want exactly once", wantType, count)
	}
}

func TestParadigmMigrationsRegisteredAfterExistingChain(t *testing.T) {
	migrations := AllMigrations(RegistryOptions{})
	if len(migrations) < 2 {
		t.Fatalf("AllMigrations returned %d migrations, want at least 2", len(migrations))
	}
	// 收编链尾：0137 写作范式汲取迁移 → 0138 阶段 B drop（202607160953）。
	if got := migrations[len(migrations)-2].ID; got != "0137_migrate_writing_paradigms" {
		t.Fatalf("penultimate migration = %q, want 0137_migrate_writing_paradigms", got)
	}
	if got := migrations[len(migrations)-1].ID; got != "0138_drop_writing_paradigm" {
		t.Fatalf("last migration = %q, want 0138_drop_writing_paradigm", got)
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

func TestParadigmExtractionJobsMigrationIdempotentAndActiveUnique(t *testing.T) {
	db := newTestDB(t)
	// 与 S1 测试一样，先建立仅含 UUID 主键的存量表，避开 SQLite
	// 不支持 DEFAULT gen_random_uuid() 的方言差异，再验证幂等补列与建索引。
	if err := db.Exec("CREATE TABLE paradigm_extraction_jobs (id uuid PRIMARY KEY)").Error; err != nil {
		t.Fatalf("prepare sqlite table: %v", err)
	}
	for run := 1; run <= 2; run++ {
		if err := runParadigmExtractionJobsMigrate(db); err != nil {
			t.Fatalf("runParadigmExtractionJobsMigrate run %d: %v", run, err)
		}
	}

	if !db.Migrator().HasTable(&models.ParadigmExtractionJob{}) {
		t.Fatal("paradigm_extraction_jobs table missing")
	}
	for _, index := range []string{
		"idx_paradigm_extraction_jobs_asset_created",
		"idx_paradigm_extraction_jobs_status_created",
		"idx_paradigm_extraction_jobs_status_updated",
		"uq_paradigm_extraction_jobs_active_asset",
	} {
		if !db.Migrator().HasIndex(&models.ParadigmExtractionJob{}, index) {
			t.Fatalf("index %q missing", index)
		}
	}

	assetID := uuid.New()
	pending := models.ParadigmExtractionJob{
		ID:        uuid.New(),
		AssetKind: models.ParadigmAssetKindDocument,
		AssetID:   assetID,
		Status:    models.ParadigmExtractionJobPending,
	}
	if err := db.Create(&pending).Error; err != nil {
		t.Fatalf("create pending job: %v", err)
	}
	duplicateActive := models.ParadigmExtractionJob{
		ID:        uuid.New(),
		AssetKind: models.ParadigmAssetKindDocument,
		AssetID:   assetID,
		Status:    models.ParadigmExtractionJobProcessing,
	}
	if err := db.Create(&duplicateActive).Error; err == nil {
		t.Fatal("duplicate active job should violate partial unique index")
	}

	for _, status := range []models.ParadigmExtractionJobStatus{
		models.ParadigmExtractionJobSuccess,
		models.ParadigmExtractionJobFailed,
		models.ParadigmExtractionJobSkippedUserEdited,
	} {
		terminal := models.ParadigmExtractionJob{
			ID:        uuid.New(),
			AssetKind: models.ParadigmAssetKindDocument,
			AssetID:   assetID,
			Status:    status,
		}
		if err := db.Create(&terminal).Error; err != nil {
			t.Fatalf("create terminal %q job alongside active row: %v", status, err)
		}
	}

	if err := db.Model(&models.ParadigmExtractionJob{}).
		Where("id = ?", pending.ID).
		Update("status", models.ParadigmExtractionJobSuccess).Error; err != nil {
		t.Fatalf("finish pending job: %v", err)
	}
	if err := db.Create(&duplicateActive).Error; err != nil {
		t.Fatalf("create new active job after previous terminal: %v", err)
	}
}
