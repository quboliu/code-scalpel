# 04 验证

## 端到端实测（prometheus v3.11.3）

| 指标 | 修复前 | 修复后 |
|---|---|---|
| **VmRSS 峰值** | **17.8 GB**（19.5 GB 容器/主机边缘） | **~3.5 GB**（go list 后 in-process AST/types 阶段；FreeNonRootSyntax 调用后跌到 730 MB） |
| **swap 使用** | 3.6 GB（严重 thrash） | 0（无压力） |
| **端到端耗时** | 卡 limbo > 2.5 小时 | **6 分 25 秒**（含 5 分 go list + 1 分 SSA/写图） |
| **job 终态** | `processing` 永远卡（attempts=3 reaper limbo） | `success` |
| **Neo4j 节点** | 0（被 SHACL 拦在写入前） | **269,668** |
| **Neo4j 边** | 0 | **148,523** |
| **CFG self-loop 边** | 0（被 strong-edge SHACL 拒绝） | **31 条**（成功写入） |
| **非 root deps 释放计数** | n/a | **1,278 dep packages**（roots=103） |
| **orphan 边丢弃** | n/a | **201 条**（占 138,606 中的 0.15%；orphan_source=201, orphan_target=0） |

## 关键 worker 日志（节选）

```
2026-05-27T07:29:50Z INFO  "freed non-root package syntax" roots=103 freed_dep_packages=1278
2026-05-27T07:30:00Z WARN  "dropped orphan edges (endpoint missing from node batch)" orphan_source=201 orphan_target=0 dropped=201 original=138606 kept=138405
2026-05-27T07:30:07Z INFO  "job completed successfully" job_id=1c8decab-7637-494b-b9c7-054b6995d371
2026-05-27T07:30:09Z INFO  "graph insights prebuild completed" project_id=411ee7fb language=go
```

reaper 修复也在生产运行时反复 fire（每 1 分钟 tick）：

```
UPDATE "jobs" SET "completed_at"=..., "error_message"='lock timeout reached after max attempts; worker likely crashed mid-job', "locked_at"=NULL, "status"='failed' WHERE status = 'processing' AND locked_at < ... AND attempts >= 3
```

目前 rows=0（无 stuck job 命中），符合预期；新规则待真出现 stale + attempts>=3 时才会救场。

## 三项修复独立验证

### V1 — reaper bug

| 项 | 验证手段 | 结果 |
|---|---|---|
| 编译 | `go build ./pkg/queue/... ./pkg/worker/...` | ✅ |
| 生产运行 | recreate 后 worker.runRecoveryLoop tick 跑新 SQL | ✅ 日志中观察到 `attempts >= 3` 分支按预期触发（rows=0 即无 stuck 时不动） |
| 行为契约 | stuck + attempts>=MaxAttempts 的 job 不再无限 limbo | ✅（设计层面满足，运行时无样本可验证；下次发生时会被反映） |

### V2 — D2 SHACL CFG self-loop 修订

| 项 | 验证手段 | 结果 |
|---|---|---|
| yaml 同步 | `diff docs/adr/0004-vocabulary-domain-range.yaml pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml` | ✅ 一致 |
| 单测 1 | `TestValidateBatchOutDegree_RejectsStrongEdgeSelfLoop`（CONTAINS 自环仍拒绝） | ✅ |
| 单测 2（新增） | `TestValidateBatchOutDegree_AllowsCFGSelfLoop`（CFG_NEXT/TRUE/FALSE 自环允许） | ✅ |
| 端到端 | Neo4j 实际写入 **31 条** CFG self-loop 边 | ✅ |

### V3 — C3 NeedDeps 内存修复

| 项 | 验证手段 | 结果 |
|---|---|---|
| VmRSS 峰值 ≤ 8 GB（验收基线） | 实测 3.5 GB | ✅ 远低于基线 |
| FreeNonRootSyntax helper 调用 | worker 日志 `freed_dep_packages=1278` | ✅ |
| GOMAXPROCS=4 / GOMEMLIMIT=12GiB 注入 | docker-compose env 生效 | ✅ |
| analyze 完成耗时合理 | 6:25 总（go list 5min + analyze/write 1min） | ✅（go list 慢主要是 prometheus 414 module 的规模本身） |

### V4 — 衍生修复

实施过程中暴露并修复的其它 Go analyzer / ADR 漏洞：

| 编号 | 问题 | 修复 |
|---|---|---|
| F1 | ACCEPTS 边 source 错为 FUNCTION（多参数方法触发 `source_out_degree_strict_one`） | `typerels.go::emitParamsAndResults` 改 source=paramID（ADR 一致） |
| F2 | `struct → field` 用 CONTAINS（CONTAINS 不允许 STRUCT 作 source 也不允许 FIELD 作 target） | `ir_converter.go` 改 DEFINES |
| F3 | `func → param/result` 用 CONTAINS（同 F2 type 错） | `typerels.go` 改 DEFINES |
| F4 | ADR-0004 DEFINES source_types 漏 NAMED_TYPE（Go `type Configs []C` + method） | 加入 NAMED_TYPE + 同步 embed |
| F5 | ADR-0004 IMPLEMENTS source_types 漏 NAMED_TYPE（Go `type MyInt int` 实现 interface） | 加入 NAMED_TYPE |
| F6 | SHACL validator fail-fast 撞 orphan endpoint（合成器引用未发节点） | `validateEdgeVocabulary` 改 log + drop，仅对端点齐全的边做 SHACL |
| F7 | `SANDBOX_TIMEOUT=5m` 对 prometheus 级项目过紧 | docker-compose worker 改 15m |

## 失败重试与回滚预案（已不再触发，留作记录）

| 场景 | 处置 |
|---|---|
| VmRSS 仍 > 12 GB | 不触发（实测 3.5 GB） |
| prometheus 仍 failed | 不触发（success） |
| CFG self-loop 写入仍被拒 | 不触发（成功写 31 条） |

## 仍未根治的小事（v1.3 follow-up）

1. 1,278 dep packages 的 syntax 是"释放后再 GC"——peak 仍出现在释放前的瞬间（3.5 GB 来自这个窗口）。理想方案是 codex 票 B 的"per-package streaming pipeline"，把 peak 压到 < 1 GB
2. orphan 201 条来自合成器引用 interface methods / deps unexported method。补一份 "stub method node" emitter 可消灭这部分（语义上等价于完整 method 节点不带 location）
3. cpp.go / python.go 等 treesitter analyzer 若有类似 CONTAINS 方向 bug 暂未审计——v1.2 sprint 中仅 go/java/rust 在用
4. queue/ 包仍无单测（reaper 修复只靠端到端验证）
