package assetcore

import (
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// newTestDB 建一个内存 sqlite，含 users 表（平台账户步骤所需）。每个测试独立 DB。
func newTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		DisableForeignKeyConstraintWhenMigrating: true,
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, _ := db.DB()
	sqlDB.SetMaxOpenConns(1)
	// sqlite 无 gen_random_uuid()，建前补 UUID。
	db.Callback().Create().Before("gorm:create").Register("gen_uuid", func(tx *gorm.DB) {
		if f := tx.Statement.Schema; f != nil {
			if pk := f.LookUpField("ID"); pk != nil {
				if v, zero := pk.ValueOf(tx.Statement.Context, tx.Statement.ReflectValue); zero || v == uuid.Nil {
					_ = pk.Set(tx.Statement.Context, tx.Statement.ReflectValue, uuid.New())
				}
			}
		}
	})
	// 裸 DDL 建 users，绕开 models.User 的 gen_random_uuid() 默认值（sqlite 不识别）。
	if err := db.Exec(`CREATE TABLE users (
		id TEXT PRIMARY KEY,
		email TEXT NOT NULL,
		password_hash TEXT NOT NULL DEFAULT '',
		display_name TEXT NOT NULL DEFAULT '',
			is_system boolean not null default false,
			is_admin boolean not null default false,
		created_at DATETIME,
		updated_at DATETIME,
		deleted_at DATETIME
	)`).Error; err != nil {
		t.Fatalf("create users: %v", err)
	}
	resetPlatformOwnerCache()
	return db
}

// ---- 执行器：执行 + 记录 + 幂等跳过 ----

func TestRunStepsExecutesAndRecords(t *testing.T) {
	db := newTestDB(t)
	calls := 0
	steps := []Step{{Order: 1, Name: "test-step", Run: func(tx *gorm.DB) error {
		calls++
		return nil
	}}}

	if err := runSteps(db, steps); err != nil {
		t.Fatalf("runSteps: %v", err)
	}
	if calls != 1 {
		t.Fatalf("calls = %d, want 1", calls)
	}
	var n int64
	if err := db.Model(&migrationRecord{}).Where("name = ?", "test-step").Count(&n).Error; err != nil {
		t.Fatalf("count record: %v", err)
	}
	if n != 1 {
		t.Fatalf("migration record count = %d, want 1", n)
	}
}

func TestRunStepsIdempotentSkipsApplied(t *testing.T) {
	db := newTestDB(t)
	calls := 0
	steps := []Step{{Order: 1, Name: "test-step", Run: func(tx *gorm.DB) error {
		calls++
		return nil
	}}}

	for i := 0; i < 3; i++ {
		if err := runSteps(db, steps); err != nil {
			t.Fatalf("runSteps run %d: %v", i, err)
		}
	}
	if calls != 1 {
		t.Fatalf("calls = %d after 3 runs, want 1 (record table must dedup)", calls)
	}
}

func TestRunStepsFailureRollsBackAndNoRecord(t *testing.T) {
	db := newTestDB(t)
	sentinel := errors.New("boom")
	steps := []Step{{Order: 1, Name: "failing-step", Run: func(tx *gorm.DB) error {
		// 副作用：建一个平台账户行，随后返回错误 → 整事务应回滚，行不应存在。
		if err := tx.Create(&models.User{Email: "rollback@x.local"}).Error; err != nil {
			return err
		}
		return sentinel
	}}}

	err := runSteps(db, steps)
	if err == nil || !errors.Is(err, sentinel) {
		t.Fatalf("runSteps err = %v, want wrap of sentinel", err)
	}
	var n int64
	db.Model(&models.User{}).Where("email = ?", "rollback@x.local").Count(&n)
	if n != 0 {
		t.Fatalf("side-effect row count = %d, want 0 (must roll back)", n)
	}
	db.Model(&migrationRecord{}).Where("name = ?", "failing-step").Count(&n)
	if n != 0 {
		t.Fatalf("migration record written for failed step = %d, want 0", n)
	}
}

// ---- 步骤 1：平台账户幂等 ----

func TestPlatformAccountStepIdempotent(t *testing.T) {
	db := newTestDB(t)
	steps := []Step{{Order: 1, Name: "01-platform-account", Run: stepCreatePlatformAccount}}

	for i := 0; i < 3; i++ {
		if err := runSteps(db, steps); err != nil {
			t.Fatalf("run %d: %v", i, err)
		}
		// 模拟重启：清记录表 + 缓存，直接重跑步骤函数也应幂等（按 email 去重）。
		if err := stepCreatePlatformAccount(db); err != nil {
			t.Fatalf("direct rerun %d: %v", i, err)
		}
	}

	var n int64
	if err := db.Model(&models.User{}).Where("email = ?", PlatformAccountEmail).Count(&n).Error; err != nil {
		t.Fatalf("count platform users: %v", err)
	}
	if n != 1 {
		t.Fatalf("platform account count = %d, want exactly 1", n)
	}

	id, err := PlatformOwnerID(db)
	if err != nil {
		t.Fatalf("PlatformOwnerID: %v", err)
	}
	if id == uuid.Nil {
		t.Fatal("PlatformOwnerID returned uuid.Nil")
	}
}

func TestPlatformOwnerIDMissingAccountErrors(t *testing.T) {
	db := newTestDB(t)
	if _, err := PlatformOwnerID(db); err == nil {
		t.Fatal("PlatformOwnerID err = nil, want error when account absent (fail-closed)")
	}
}

// ---- 对等断言助手：成功 + 失败路径 ----

func TestAssertRowCountUnchanged(t *testing.T) {
	db := newTestDB(t)
	db.Create(&models.User{Email: "a@x.local"})
	db.Create(&models.User{Email: "b@x.local"})

	if err := AssertRowCountUnchanged(db, "users", 2); err != nil {
		t.Fatalf("expected pass, got %v", err)
	}
	if err := AssertRowCountUnchanged(db, "users", 3); err == nil {
		t.Fatal("expected failure when before != after, got nil")
	}
}

func TestAssertIDSetEqual(t *testing.T) {
	db := newTestDB(t)
	u1 := models.User{Email: "a@x.local"}
	u2 := models.User{Email: "b@x.local"}
	db.Create(&u1)
	db.Create(&u2)
	before := []string{u1.ID.String(), u2.ID.String()}

	// 相等：查询全部 id。
	if err := AssertIDSetEqual(db, "users", before, db.Model(&models.User{})); err != nil {
		t.Fatalf("expected equal, got %v", err)
	}
	// 不等：迁移前少一个 id。
	if err := AssertIDSetEqual(db, "users", before[:1], db.Model(&models.User{})); err == nil {
		t.Fatal("expected failure when id sets differ, got nil")
	}
}
