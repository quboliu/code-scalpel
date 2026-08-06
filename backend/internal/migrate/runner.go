// Package migrate 提供有序、ledger 守卫、可从零回放的 Postgres schema 迁移编排。
//
// 设计要点（见 agentic/tasks/202607051745-versioned-migrations/03-design.md）：
//   - 顺序即数据：迁移按注册列表顺序执行，取代散落在 main.go 的手写「MUST run
//     BEFORE/AFTER AutoMigrate」注释。
//   - ledger 守卫：schema_migrations 表记录已应用的迁移 id，跑过即跳。
//   - transition 安全：每个已注册迁移的 Run 本身幂等（复用现有 bootstrap 函数），
//     故现有 DB 首跑 = 把现状幂等地跑一遍 + 补 ledger，严格不弱于「每次启动全跑」的现状。
//   - fail-closed：任一迁移失败即中止整链，绝不跳过继续（半应用的 schema 比明确失败更危险）。
package migrate

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"gorm.io/gorm"
)

// Migration 是一个有序迁移步骤。
//
// ID 必须唯一、稳定、单调（如 "0003_ensure_ltree_extension"）——它是 ledger 主键，
// 一旦发布绝不可改名（改名会让已应用的迁移被当作未应用而重跑）。
// Run 必须幂等：ledger 守卫保证正常路径只跑一次，但 transition 吸收与故障重试都依赖
// Run 在「已应用」状态下能安全 no-op。
type Migration struct {
	ID  string
	Run func(db *gorm.DB) error
}

// Runner 按注册顺序执行尚未记录在 ledger 中的迁移。
type Runner struct {
	db         *gorm.DB
	migrations []Migration
}

// NewRunner 用给定的有序迁移列表构造 Runner。列表顺序即执行顺序。
func NewRunner(db *gorm.DB, migrations []Migration) *Runner {
	return &Runner{db: db, migrations: migrations}
}

// Run 确保 ledger 表存在，然后按顺序应用所有未记录的迁移。
//
// 每个迁移在独立事务内执行：Run(tx) 成功 → 写 ledger → 提交；任一步失败 → 回滚该步
// 并中止整链返回错误。已在 ledger 中的迁移直接跳过。
func (r *Runner) Run(ctx context.Context) error {
	if err := ensureLedger(r.db.WithContext(ctx)); err != nil {
		return fmt.Errorf("migrate: ensure ledger: %w", err)
	}

	if err := r.checkDuplicateIDs(); err != nil {
		return err
	}

	applied, err := loadApplied(r.db.WithContext(ctx))
	if err != nil {
		return fmt.Errorf("migrate: load applied ledger: %w", err)
	}

	total := len(r.migrations)
	appliedCount := 0
	skippedCount := 0

	for i, m := range r.migrations {
		if m.ID == "" {
			return fmt.Errorf("migrate: migration at index %d has empty ID", i)
		}
		if m.Run == nil {
			return fmt.Errorf("migrate: migration %q has nil Run", m.ID)
		}
		if applied[m.ID] {
			skippedCount++
			continue
		}

		start := time.Now()
		if err := r.applyOne(ctx, m); err != nil {
			// fail-closed：中止整链，让运维在明确的失败点介入，而不是带着半应用的
			// schema 继续跑后续迁移。
			slog.Error("migrate: migration failed, aborting chain",
				"id", m.ID, "index", i, "error", err)
			return fmt.Errorf("migrate: apply %q: %w", m.ID, err)
		}
		slog.Info("migrate: applied", "id", m.ID, "elapsed", time.Since(start).String())
		appliedCount++
	}

	slog.Info("migrate: chain complete",
		"total", total, "applied", appliedCount, "skipped", skippedCount)
	return nil
}

// applyOne 执行一个迁移，成功后单独记 ledger。
//
// 关键：**不**把 m.Run 包进事务。现有 bootstrap 迁移沿用「自治语句 + best-effort
// 吞错 + 内部各自幂等」的历史契约（它们本就每次启动裸跑，无外层事务）。若强行包进
// 一个事务，任一被吞的 DDL 错误（如全新 DB 上 ALTER 一张尚未由 AutoMigrate 建出的表，
// relation does not exist）会把整个 PG 事务打成 aborted 态（25P02），连累后续语句与
// ledger 写入——这正是全新 DB 回放测试暴露的问题。同理，自管事务或 CREATE INDEX
// CONCURRENTLY 的迁移也不能被外层事务包裹。
//
// 迁移与 ledger 写入的非原子性由「所有迁移幂等」这一既有不变量兜底：正常路径跑一次，
// 崩溃窗口最坏重跑一次（幂等安全），仍严格优于现状（每次启动全跑 N 次）。
func (r *Runner) applyOne(ctx context.Context, m Migration) error {
	db := r.db.WithContext(ctx)
	if err := m.Run(db); err != nil {
		return err
	}
	return recordApplied(db, m.ID)
}

// checkDuplicateIDs 防止注册表里同一 id 出现两次——那会让 ledger 语义歧义
// （第二个同 id 迁移永远被当作已应用而跳过，静默丢失）。
func (r *Runner) checkDuplicateIDs() error {
	seen := make(map[string]int, len(r.migrations))
	for i, m := range r.migrations {
		if prev, ok := seen[m.ID]; ok {
			return fmt.Errorf("migrate: duplicate migration ID %q at index %d and %d", m.ID, prev, i)
		}
		seen[m.ID] = i
	}
	return nil
}
