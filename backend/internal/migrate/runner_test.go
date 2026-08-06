package migrate

import (
	"context"
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func newTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	return db
}

// sqlite 的 ledger DDL 与 Postgres 略有方言差异（TIMESTAMPTZ / now()），
// 测试里用 sqlite 兼容的建表，验证 runner 编排语义而非 PG 特有 DDL。
func ensureLedgerSQLite(t *testing.T, db *gorm.DB) {
	t.Helper()
	err := db.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
		id TEXT PRIMARY KEY, applied_at TEXT, checksum TEXT)`).Error
	if err != nil {
		t.Fatalf("ensure ledger: %v", err)
	}
}

func TestRunnerAppliesInOrderOnce(t *testing.T) {
	db := newTestDB(t)
	ensureLedgerSQLite(t, db)

	var order []string
	migs := []Migration{
		{ID: "0001_a", Run: func(*gorm.DB) error { order = append(order, "a"); return nil }},
		{ID: "0002_b", Run: func(*gorm.DB) error { order = append(order, "b"); return nil }},
		{ID: "0003_c", Run: func(*gorm.DB) error { order = append(order, "c"); return nil }},
	}

	// 首跑：全部应用，顺序为注册顺序。
	r := &Runner{db: db, migrations: migs}
	if err := r.runWithoutLedgerDDL(context.Background()); err != nil {
		t.Fatalf("first run: %v", err)
	}
	if got := order; len(got) != 3 || got[0] != "a" || got[1] != "b" || got[2] != "c" {
		t.Fatalf("order = %v, want [a b c]", got)
	}

	applied, err := loadApplied(db)
	if err != nil {
		t.Fatalf("loadApplied: %v", err)
	}
	if len(applied) != 3 {
		t.Fatalf("ledger rows = %d, want 3", len(applied))
	}

	// 二次跑：全部跳过，Run 不再执行。
	order = nil
	if err := r.runWithoutLedgerDDL(context.Background()); err != nil {
		t.Fatalf("second run: %v", err)
	}
	if len(order) != 0 {
		t.Fatalf("second run executed %v, want none", order)
	}
}

func TestRunnerFailClosedAbortsChain(t *testing.T) {
	db := newTestDB(t)
	ensureLedgerSQLite(t, db)

	var ran []string
	sentinel := errors.New("boom")
	migs := []Migration{
		{ID: "0001_ok", Run: func(*gorm.DB) error { ran = append(ran, "ok"); return nil }},
		{ID: "0002_fail", Run: func(*gorm.DB) error { ran = append(ran, "fail"); return sentinel }},
		{ID: "0003_after", Run: func(*gorm.DB) error { ran = append(ran, "after"); return nil }},
	}

	r := &Runner{db: db, migrations: migs}
	err := r.runWithoutLedgerDDL(context.Background())
	if !errors.Is(err, sentinel) {
		t.Fatalf("err = %v, want wraps sentinel", err)
	}
	// 失败步之后的迁移绝不执行（fail-closed）。
	if len(ran) != 2 || ran[1] != "fail" {
		t.Fatalf("ran = %v, want [ok fail]", ran)
	}
	// 失败步的 ledger 未写入（事务回滚），成功步已记录。
	applied, _ := loadApplied(db)
	if !applied["0001_ok"] || applied["0002_fail"] || applied["0003_after"] {
		t.Fatalf("ledger = %v, want only 0001_ok", applied)
	}
}

func TestRunnerRejectsDuplicateID(t *testing.T) {
	db := newTestDB(t)
	ensureLedgerSQLite(t, db)
	migs := []Migration{
		{ID: "0001_dup", Run: func(*gorm.DB) error { return nil }},
		{ID: "0001_dup", Run: func(*gorm.DB) error { return nil }},
	}
	r := &Runner{db: db, migrations: migs}
	if err := r.runWithoutLedgerDDL(context.Background()); err == nil {
		t.Fatal("want duplicate-ID error, got nil")
	}
}

// runWithoutLedgerDDL 跳过 PG 专用的 ensureLedger（TIMESTAMPTZ/now()），
// ledger 表由测试用 sqlite 方言预建；其余编排逻辑与 Run 完全一致。
func (r *Runner) runWithoutLedgerDDL(ctx context.Context) error {
	if err := r.checkDuplicateIDs(); err != nil {
		return err
	}
	applied, err := loadApplied(r.db.WithContext(ctx))
	if err != nil {
		return err
	}
	for i, m := range r.migrations {
		if applied[m.ID] {
			continue
		}
		if err := r.applyOne(ctx, m); err != nil {
			return wrapApply(m.ID, i, err)
		}
	}
	return nil
}

func wrapApply(id string, _ int, err error) error {
	return &applyError{id: id, err: err}
}

type applyError struct {
	id  string
	err error
}

func (e *applyError) Error() string { return "migrate: apply " + e.id + ": " + e.err.Error() }
func (e *applyError) Unwrap() error { return e.err }
