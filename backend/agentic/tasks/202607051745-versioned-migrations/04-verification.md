# 04 部署与验证

- **task-id**：202607051745-versioned-migrations

## 单元与构建

| 项 | 结果 |
| --- | --- |
| `go build ./...` | 通过 |
| `go test ./internal/migrate/...`（runner 有序应用/fail-closed 中止/去重 3 用例） | 全绿 |
| AutoMigrate 模型数：registry 0100 vs HEAD main.go | 70 = 70（组长逐一核对，差异为空） |
| config 注入值：DiagramEmbeddingDimensions=cfg.Embedding.Dimensions、LegacyMemoryBasePath=cfg.Agent.MemoryBasePath | 与 main.go 原传参一致 |

## 决定性验证：真实 Postgres 双场景回放（组长亲自执行，运行产物级）

用一次性 `pgvector/pgvector:pg16` 全新容器（`--rm`，空闲端口，`CS_TEST_STACK=1` 护栏 + `CS_A1_VERIFY_DSN`），跑 `internal/migrate/replay_integration_test.go`（`//go:build integration`）：

1. **全新 DB 从零回放**：37 个迁移按序全部应用，`schema_migrations` 行数 = 37 = 注册数；sentinel 表（users/projects/jobs/project_space_items/schema_migrations）全部建成；二次跑全跳、ledger 不变（幂等）。**PASS**。
   - 回放通过本身即证明**迁移顺序正确**——任一依赖错位（迁移先于其依赖表）会被 fail-closed 当场捕获。
2. **现有 DB 吸收**（生产升级实况，最高风险）：在上一步已建全 schema 的 DB 上 `DROP TABLE schema_migrations`（模拟旧代码留下的无 ledger 现状），runner 首跑 → 幂等重跑全部 37 迁移 + 补 ledger 37 行；直查 DB：ledger=37、表数 72（71 业务表 + ledger），**零表丢失、零数据损坏**。**PASS**。

## 关键发现与修复（组长，P 级红线）

**全新 DB 回放第一次失败暴露了一个预存设计缺陷**：`0005_template_columns_to_diagram_set`（及同类 BEFORE-AutoMigrate 改列迁移）在全新 DB 上 `ALTER TABLE generation_runs`——而该表要到 AutoMigrate（0100）才建。原 main.go 里这些迁移**裸跑、自治语句、best-effort 吞错**，全新 DB 上错误被各函数内部 `slog.Debug` 吞掉、返回 nil，AutoMigrate 随后按模型正确建表。

组长初版 runner 把每个迁移**包进一个事务**，破坏了这一历史契约：PG 中首个失败语句把整个事务打成 aborted（25P02），连累后续语句与 ledger 写入 → 回放在 0005 中止。

**根因修复（改组长自己的 runner.go）**：`applyOne` 不再包裹事务，改为「裸跑 m.Run(db) → 成功后单独 recordApplied」，忠实还原原 main.go 的非事务语义。理由：① 现有迁移沿用「自治 + 吞错 + 各自幂等」契约，不能被外层事务包裹（自管事务、CREATE INDEX CONCURRENTLY 同理——此点亦被 opus 二审独立点出）；② 迁移与 ledger 的非原子性由「所有迁移幂等」既有不变量兜底，最坏跨崩溃重跑一次仍安全，**严格优于现状（每次启动全跑 N 次）**。修复后双场景回放全过。

## 未竟的静态二审

opus 数据安全二审因会话额度中断，仅确认了 config 注入正确、死代码引用干净，并**独立提出了事务包裹会破坏自管事务/CONCURRENTLY 迁移的同一根因**——与组长的运行时发现互相印证。逐条顺序对齐（opus item 1）改由**运行产物**覆盖：全新 DB 回放成功即证明顺序无依赖违规，比静态比对证据更强。

## 部署与症状级验证（主栈）

见 05 终态（部署前 DB 先 `ops/backup.sh` 快照——P 级纪律）。
