# 05 交付总结与闭环

- **task-id**：202607051745-versioned-migrations
- **状态**：已闭环（评审红线 R2 清账，A1 完成）

## 变更说明

1. **迁移 ledger + 有序 runner**（`internal/migrate/`，核心由组长亲自实现）：
   - `runner.go`：按注册顺序执行未记录迁移，**非事务裸跑 + 单独记 ledger**（忠实还原原 main.go 语义，避免事务 abort 破坏吞错型迁移）；fail-closed（任一失败中止整链）；去重守卫；
   - `ledger.go`：`schema_migrations` 表（id 主键 + applied_at + checksum 预留），applied_at 用 Go 侧时间戳（可移植）；
   - `registry.go`（codex）：37 条有序迁移，编号即顺序——BEFORE 组 0001–0008、`0100_gorm_automigrate`（70 模型）、AFTER 组 0101–0128；config 依赖迁移经 `RegistryOptions` 注入维度/路径；
2. **main.go 收敛**：~150 行内联迁移 → `migrate.NewRunner(db, migrate.AllMigrations(opts)).Run(ctx)`；seeds（EnsureDemoUser/EnsureSystemSkills/EnsureDemoAccountSeedAssets 等）保留在 runner 之后（seeds 非迁移，不进 ledger）；
3. **删死代码**：`scripts/migrations/`（16 组从未被执行的编号 SQL）+ Dockerfile.server 的 `COPY .../migrations`；
4. **CI 回放门禁**：`internal/migrate/replay_integration_test.go`（`//go:build integration` + `CS_TEST_STACK` 护栏）——全新 DB 从零回放 + 现有 DB 吸收 + 幂等重跑断言；ci.yml integration job 加占位步骤（workflow 禁用中，接入即生效）。

## 达成的目标

- 顺序从「手写注释部落知识」变为「注册列表数据」，加表 = 加编号迁移步骤，不碰 main 手工排序；
- 每个 DB 有 `schema_migrations` 记录「到了哪一版」；
- **可从零回放**（运行产物证明）——这是版本化迁移链的核心承诺，原双轨做不到（原 BEFORE 迁移在真正全新 DB 上靠吞错蒙混）；
- 迁移从「每启动全跑」降为「跑一次」（ledger 守卫），启动更快、语义更清。

## 症状级验证结论（详见 04）

真实 Postgres 双场景回放全过（全新 37 应用 / 现有吸收无损）；主栈部署终态见下。

## 部署与症状级验证终态（2026-07-06 实测，真实主栈 DB）

部署前 `ops/backup.sh` 快照（pg-20260705-211319.sql.gz，28M）。重建 server 对**现有主栈 DB（71 张表、真实数据）**首次跑新 runner：

- `schema_migrations` 创建并填 37 行；表数 71 → 72（仅加 ledger，**零业务表丢失**）；
- 迁移日志：`chain complete total=37 applied=37 skipped=0`（全部幂等吸收现状）；`/health` 200、登录 200；
- **二次启动幂等**：`chain complete total=37 applied=0 skipped=37`，ledger 不变。

四场景全部运行产物级通过：隔离栈全新 DB 回放（37 应用）、隔离栈现有 DB 吸收、**真实主栈 DB 吸收无损**、二次启动全跳。

## 风险与回滚（P 级）

- 本任务**不删任何业务表/列/数据**，只加 ledger 表 + 重排执行顺序，无破坏性 DDL；
- 回滚：revert 单 commit → main.go 恢复内联迁移；残留的 schema_migrations 表旧代码不读，无害；
- 生产首跑前 pg_dump 快照（ops/backup.sh）；首跑失败会中止在失败步，修复后从 ledger 断点续。

## 遗留交接

- down/回滚 SQL 全覆盖（本期只保证 up 链有序可回放 + ledger）；
- 部分吞错型 BEFORE 迁移可进一步加「表不存在即显式 return」的干净守卫（现状靠内部吞错，回放已证可用，非阻塞）；
- CI 回放门禁待 runner 接入后启用（见 [[ci-runner-shelved]]）。
