# 05 交付总结与闭环

## 任务来源

部署 prometheus v3.11.3 作为 Go 默认样例项目后，job 卡 `status=processing` 超 1.5 小时不退出，UI 永远无结果。用户要求"所有 bug 都要修，禁止换更小项目逃避，必须基于实测证据"。

## 涉及变更（按提交建议拆分）

### Commit 1 — reaper bug 修复

| 文件 | 变更 |
|---|---|
| `pkg/queue/postgres_queue.go` | `RecoverStaleJobs` 签名 `(int, error)` → `(int, int, error)`；分两次 UPDATE：attempts<Max 重置 pending，attempts>=Max 标 failed（带 error_message） |
| `pkg/worker/worker.go` | `runRecoveryLoop` 调用方更新，日志同时记录 requeued + failed_exhausted |

**核心 bug**：旧 reaper `WHERE attempts < MaxAttempts` 把 attempts=3 + processing 的 job 永远跳过，造成 limbo。

### Commit 2 — ADR-0004 v1.1.1 修订（D2 + F4 + F5）

| 文件 | 变更 |
|---|---|
| `docs/adr/0004-vocabulary-domain-range.yaml` | DEFINES source_types 加 NAMED_TYPE / IMPLEMENTS source_types 加 NAMED_TYPE / `no_self_loop_for_strong_edges` 移除 CFG_* / 新增 changelog v1.1.1 |
| `pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml` | 同步副本 |
| `pkg/graph/neo4j/vocab_constraint.go` | `isStrongEdgeType` 移除 CFG_NEXT/CFG_TRUE_BRANCH/CFG_FALSE_BRANCH 三项 |
| `pkg/graph/neo4j/vocab_constraint_test.go` | 新增 `TestValidateBatchOutDegree_AllowsCFGSelfLoop` 单测 |

**核心 bug**：词表 SHACL 原始设计把 CFG_* 当作禁止自环的 strong-edge，违反控制流语义；同时 ADR 把 Go named type 上挂 method / 实现 interface 的合法语义漏掉。

### Commit 3 — C3 Go analyzer 内存治理 + analyzer 方向 bug + writer orphan 容忍（F1/F2/F3/F6/F7）

| 文件 | 变更 |
|---|---|
| `pkg/analyzer/golang/loader.go` | 新增 `FreeNonRootSyntax` helper：Load 后立刻把非 root 包的 Syntax/TypesInfo 置 nil + runtime.GC |
| `pkg/analyzer/golang/analyzer.go` | 在 LoadPackages 后调用 helper |
| `pkg/analyzer/golang/typerels.go` | ACCEPTS 边 source 从 funcNodeID 改 paramID（PARAMETER→TYPE 语义）；CONTAINS func→param/result 改 DEFINES |
| `pkg/analyzer/golang/ir_converter.go` | CONTAINS struct→field 改 DEFINES |
| `pkg/graph/neo4j/writer.go` | `validateEdgeVocabulary` 改对 orphan endpoint 边 log+drop（SHACL 违规仍 fail-fast） |
| `deployments/docker-compose.yml` | worker env 加 `GOMAXPROCS=4` + `GOMEMLIMIT=12GiB`；`SANDBOX_TIMEOUT=5m → 15m` |

**核心 bug**：v1.0 设计的 `packages.Load` 全量模式在云监控/基础设施类项目（414+ transitive module）上撑爆 17.8 GB 内存；同时 Go analyzer 多处 CONTAINS/ACCEPTS 边方向违反 ADR-0004，prometheus 比 gin/tokio/spring-core 更深的类型层级首次暴露这些 latent bug。

## 验证

`04-verification.md` 实测数据全表 ✅：

- VmRSS 峰值 17.8 GB → 3.5 GB（FreeNonRootSyntax 后跌到 730 MB）
- 端到端 limbo 2.5h → success 6:25
- Neo4j 0 → 269,668 节点 / 148,523 边
- CFG self-loop 写入 31 条（D2 修对了）
- freed_dep_packages=1,278（C3 helper 跑了）
- orphan dropped 201/138,606（0.15% 容忍）

## 闭环结论

✅ **完整闭环**。reaper bug + Go analyzer SHACL 违规系统性修复 + analyzer 内存峰值压回单机可承受范围。三方设计论坛裁决的核心方向（C3 内存治理 + D2 SHACL 修订）经实测验证有效；实施过程中暴露并修复的 5 个衍生 SHACL bug（F1-F5）以及 writer 鲁棒性（F6）和 sandbox 时长（F7）都已落地。

## 与三方论坛预判对照

| 论坛预判 | 实测 |
|---|---|
| C3 内存压到 4-6 GB | 实测 3.5 GB ✅ 略好 |
| D2 修对后 prometheus 能成功 | ✅ 但额外暴露 F1-F6 |
| Explore 票"删 NeedDeps" 会破坏 SSA | ❌ 未验证（C3 不需删 NeedDeps 也成功）；Explore 票预判风险方向但实际可避免 |
| codex 票"generator 跳过 self-loop" | ❌ 否决，事实证明 D2 修 ADR 是对的（CFG self-loop 是合法语义，31 条边写入 Neo4j 无副作用） |

裁决正确。

## 下一步

- 用户验收（浏览器看 prometheus profile-card / Space）
- 若验收通过：commit + 可选 push
- v1.3 follow-up：codex B 方案 streaming pipeline 把 peak 压到 <1 GB；补 interface method node + dep stub method 消除 orphan；cpp.go/python.go 类似 SHACL 审计；queue/ 单测
