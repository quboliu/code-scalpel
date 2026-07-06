# 01 需求分析

- **task-id**：202607051745-versioned-migrations
- **级别**：**P**（数据库结构演进机制变更——最高数据风险）
- **来源**：架构评审红线 **R2** + 债务，一步到位项 **A1**。

## 背景（取证修正了评审的「三轨」判断）

评审说迁移「三轨并行」。取证证实：
- `scripts/migrations/` 的 16 组编号 SQL 是**死代码**——全仓无任何代码执行它们（Dockerfile 只 `COPY ... optional`），它们误导 reviewer 以为是迁移真源；
- 真实 schema 演进 = **两轨**：① `cmd/server/main.go` 的 GORM `AutoMigrate`（本切片实测当前清单为 70 个模型，靠 GORM 内部幂等）；② `internal/bootstrap/` 约 30 个命令式 Go 迁移函数（migrate_*/backfill_*/drop_*/rename_*/ensure_*），**执行顺序靠代码里手写注释「MUST run BEFORE/AFTER AutoMigrate」维护**，无 ledger、无版本、无回放、每次启动全跑一遍靠各自内部幂等。

风险本质：顺序是「部落知识」（注释）而非「代码事实（ledger）」；无「这个 DB 到了哪一版」的记录；无从零回放的 CI 保障；加一张表要改 558 行 main + 手工排序。

## 目标（安全增量，非大爆炸重写）

**不**一次性把 75 模型 + 30 函数重写成 SQL（那正是 AGENTS.md 警告的大爆炸迁移灾难）。本任务建立**机制与纪律**、安全吸收现状：

1. 引入**迁移 ledger**（`schema_migrations` 表）+ 轻量有序 runner（Go 原生，避免重依赖 golang-migrate 的 CLI/driver 耦合，但语义对齐）；
2. 把现有 bootstrap 函数**按显式有序列表注册**（把「BEFORE/AFTER AutoMigrate」的手写注释固化为列表位置——部落知识变代码事实），每步经 ledger 守卫「跑过即跳」——**严格比现状更安全**（现状每次全跑）；
3. AutoMigrate 作为 ledger 中一个早期步骤纳入有序链（transition 期保留其能力，但纳入统一编排）；
4. 删除死代码 `scripts/migrations/`（消除误导）；
5. CI 加**从零回放**门禁（隔离栈全新 DB 跑完整链 → 成功 = 链自洽）；
6. 立纪律：新 schema 变更**必须**新增编号迁移步骤，禁止再加 AutoMigrate 新模型或裸 bootstrap 函数。

## 非目标

- 不把历史 bootstrap 函数逐个反写为纯 SQL（它们是幂等 Go，纳入 ledger 即达标）；
- 不引入 golang-migrate 二进制依赖（用原生 runner）；
- 不做 down/回滚 SQL 全覆盖（本期只保证 up 链有序可回放 + ledger；down 留后续）。

## 用户故事

- 作为运维，新部署到一个全新 DB，迁移链从零有序跑完、每步记入 ledger，再启动幂等跳过——不再靠「AutoMigrate 碰巧幂等」；
- 作为开发，加一张表 = 加一个编号迁移步骤，不碰 main 的手工排序。

## 影响范围

- `cmd/server/main.go`（迁移编排收敛为调 runner）、`internal/bootstrap/`（函数注册进有序表，实现基本不动）、新增 `internal/migrate/`（runner + ledger + registry）、删 `scripts/migrations/`、CI（回放门禁）。

## 约束与风险（P 级——见 03 完整风险/回滚/灰度/监控）

- **最高风险**：ledger 吸收现状时，若把未实际应用的迁移误标为已应用 → schema 缺失。缓解：transition 首跑**执行**每个已注册迁移（其内部幂等保证已应用的 no-op），再记 ledger——不做「盲标 baseline」；
- AutoMigrate 纳入 ledger 后语义变化需在隔离栈的**全新 DB** 与**现有 DB 副本**双场景验证；
- 绝不在主栈实测破坏性路径——用 `scripts/test-stack.sh` 隔离栈。

## 验收标准

1. 隔离栈全新 DB：runner 从零跑完整链，`schema_migrations` 记录全部步骤，二次启动全跳过（幂等）；
2. 现有 DB 场景（主栈 DB 的隔离副本或等价）：runner 首跑安全吸收（无重复建表报错、无数据损坏），ledger 补齐；
3. `go build ./...` + 全量测试绿；死代码 SQL 删除后无引用残留；
4. CI 回放门禁定义就绪（workflow 禁用中，接入即生效）；
5. 主栈重新部署 server：AutoMigrate/bootstrap 经新 runner 正常、`/health` 200、登录与 codesets 冒烟正常。
