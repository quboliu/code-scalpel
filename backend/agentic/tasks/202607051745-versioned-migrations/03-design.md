# 03 方案设计（P 级，含风险/回滚/灰度/监控）

- **task-id**：202607051745-versioned-migrations
- **分工**：runner 与 ledger 事务语义、transition 吸收策略由 Claude 定稿并**亲自实现核心**（数据安全红线，不下放）；bootstrap 函数注册、死代码删除、CI 门禁等机械部分派 codex；opus subagent 做「transition 吸收不丢 schema」的数据安全二审；隔离栈双场景验证 Claude 执行。

## 核心机制（`internal/migrate/` 新包，Claude 亲自实现）

```go
// Migration 是一个有序迁移步骤：id 唯一且单调，Run 幂等（内部已保证或由 ledger 守卫）。
type Migration struct {
    ID   string                      // "0001_ensure_extensions"（有序、稳定、永不改）
    Run  func(db *gorm.DB) error     // 复用现有 bootstrap 函数或裸 SQL 闭包
}

// Runner 按注册顺序执行未记录的迁移，成功后记 ledger。
type Runner struct { db *gorm.DB; migrations []Migration }

func (r *Runner) Run(ctx context.Context) error
```

**ledger 表**（runner 首步自建）：
```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
    id          TEXT PRIMARY KEY,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    checksum    TEXT   -- 预留：Run 的稳定标识，暂存 id
);
```

**执行语义（数据安全核心）**：
- 每个 migration 在**独立事务**内：`已在 ledger → 跳过`；否则 `BEGIN → Run(tx) → INSERT ledger → COMMIT`；任一步失败 → 回滚该步 + 中止整链（fail-closed，不跳过继续）；
- **transition 吸收策略（关键，杜绝丢 schema）**：不做「盲标 baseline」。首跑对每个已注册迁移**真正执行**——因函数幂等，已应用的自然 no-op，未应用的补上——执行成功才记 ledger。即「现有 DB 首跑 = 把现状跑一遍幂等操作 + 补 ledger」，**严格 ≥ 现状安全性**（现状本就每启动全跑，只是没记录）；
- AutoMigrate 包成一个 migration 步骤（`0100_gorm_automigrate`，Run 内调 `db.AutoMigrate(所有模型)`），保持其在 BEFORE/AFTER 之间的位置。

## 迁移注册表（`internal/migrate/registry.go`）

按现序编号（BEFORE=00xx，AutoMigrate=0100，AFTER=01xx）：
```
0001_drop_legacy_doccollection_slug_index
0002_create_pgvector_extension
0003_ensure_ltree_extension        → bootstrap.EnsureLtreeExtension
0004_rename_blob_etag_column       → bootstrap.RenameBlobETagColumn
... （BEFORE 组逐一）
0100_gorm_automigrate              → db.AutoMigrate(models...)
0101_backfill_advisor_to_unified   → bootstrap.BackfillAdvisorToUnified
... （AFTER 组逐一，保持现序）
```
**顺序即列表位置**——手写注释的 BEFORE/AFTER 部落知识固化为数据。

## 变更点

1. 新增 `internal/migrate/{runner,registry,ledger}.go` + 单测（全新 DB 全跑 / 二次全跳 / 中途失败中止 / ledger 记录正确，用 sqlite 或隔离 PG）；
2. `cmd/server/main.go`：内联迁移 → `migrate.NewRunner(db, migrate.AllMigrations(migrate.RegistryOptions{...})).Run(ctx)`（seeds 保留在其后，不进 runner；embedding 维度与 legacy memory 路径从现有 `cfg` 注入）；
3. bootstrap 函数**基本不动**（仅个别签名归一），继续作为 Run 闭包被注册；
4. 删除 `scripts/migrations/`（死代码）+ Dockerfile.server 的 `COPY .../migrations` 行；
5. CI：`.github/workflows/ci.yml` 的 integration job 加「全新 DB 从零回放」步骤（隔离栈 + 断言 ledger 行数 = 注册数）。

## Codex 机械切片实施补充

- AutoMigrate 模型清单以当前 `cmd/server/main.go` 为准，机械计数为 70 个；用户口径中的 75 个未在当前文件中出现，本切片不擅自补模型。
- seed 前仍存在 DropLegacyTemplateTables / assetcore.Run / vector dim / memory indexes / legacy memory import 等迁移或数据收敛步骤；这些不是 seed，本切片纳入 `internal/migrate/registry.go` 的 `0121` 起后置步骤。
- `PlatformOwnerID` 原本在 cleanup 与 import 前作为 fail-closed 校验执行；registry 中拆成 `0126_memory_platform_owner` 断言迁移，并在 `0128_import_legacy_global_memory` 内重新读取 owner，保证 ledger 断点续跑时不依赖进程内临时变量。

## 风险评估（P 级）

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| transition 误标已应用 → schema 缺失 | 高 | **不盲标**：首跑真执行每个幂等迁移再记 ledger；隔离栈用「现有 DB 副本」验证首跑无损 |
| AutoMigrate 纳入 runner 后行为漂移 | 中 | 步骤内逐字节保留原 `db.AutoMigrate(同一模型列表)`；全新+现有双场景验证 schema 一致 |
| 某 bootstrap 非幂等（隐藏假设） | 中 | 逐个核对幂等性（opus 二审重点）；ledger 守卫本身提供「只跑一次」兜底 |
| 删死代码 SQL 影响未知消费者 | 低 | 已 grep 证实零执行者；Dockerfile COPY 一并删 |

## 回滚方案

- 代码回滚：revert 单 commit → main.go 恢复内联迁移；`schema_migrations` 表残留无害（旧代码不读它）；
- 数据层：本任务**不删任何表/列/数据**（只加 ledger 表 + 重排执行），无破坏性 DDL，无需数据回滚；
- 若 runner 首跑在某 DB 失败：中止在失败步（事务已回滚该步），修复该迁移后重跑从 ledger 断点续。

## 灰度/分批发布

- 单机 dev 无灰度面；生产化后此机制随 Phase 0 环境分离进 prod，首个 prod 部署在 DB 快照后执行（运维 SOP）；
- 建议 prod 首跑前 `pg_dump` 快照（ops/backup.sh 已具备）。

## 监控观察点

- runner 每步 `slog.Info` 记 id + applied/skipped + 耗时；失败 `slog.Error` 记 id + err；
- `schema_migrations` 表行数 = 版本进度；
- 启动总迁移耗时（可后续加 metric，本期日志足够）。

## 验证方案

1. `internal/migrate` 单测（4 场景）+ `go build ./...` + 全量测试；
2. **隔离栈全新 DB**（`scripts/test-stack.sh up`，`CS_TEST_STACK=1`）：起 server → 日志见有序迁移 → `SELECT count(*) schema_migrations` = 注册数 → 重启 server → 全 skipped；
3. **现有 DB 吸收**：向隔离栈 DB 先跑一版旧代码建现状（或导入结构），再切新 runner → 首跑无「already exists」致命错、ledger 补齐、schema diff 为空；
4. 主栈重新部署 server（**DB 先 ops/backup.sh 快照**）→ /health 200 + 登录/codesets 冒烟；
5. opus 二审：逐个确认 transition 吸收不丢 schema、AutoMigrate 步骤等价、bootstrap 幂等性。
