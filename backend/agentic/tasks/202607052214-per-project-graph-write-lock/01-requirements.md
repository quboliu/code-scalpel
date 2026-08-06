# 01 需求分析

- **task-id**：202607052214-per-project-graph-write-lock
- **级别**：**P**（并发协调核心 + 生产吞吐 + 数据一致性红线）
- **来源**：架构评审债务 **D1**（全局图写锁并发=1 是吞吐第一瓶颈）、路线图 **P0-2**。

## 背景（取证修正了框架）

`pkg/coordination/GraphWriteLimiter` 用单一 advisory 命名空间 42042 + `GRAPH_WRITE_MAX_CONCURRENCY=1`——**所有语言、所有项目、所有用户的 Neo4j 写入收敛到全局一个槽位**。10 个用户同时分析即排队 10 倍时延。

取证关键：
- **legacy 路径（默认，`CS_INCREMENTAL_ENABLED=false`）**：不持项目锁，`maxSlots=1` 是同项目写入串行化的**唯一守卫**——这就是它必须=1 的原因；
- **incremental 路径（默认关闭）**：`incremental_executor.go` 已持单参 `pg_advisory_lock(projectAdvisoryLockKey)` 项目锁串行化整个 run，`GraphWriteLimiter` 在此仅作全局容量。

即：全局锁一身兼二职——**同项目正确性串行** + **全局容量护 Neo4j**。降并发不能简单调大 maxSlots（会让同项目写入在 legacy 路径并发互毁：`WriteIRIncremental` 有「删全项目 active 边 + 重建」相位）。

## 目标

把两个关注点在锁层显式分离，两路径统一：

1. **正确性（per-project 串行）**：同一 project 的图写入绝不并发——`pg_try_advisory_lock(NS_PROJECT, hash32(projectID))`；
2. **容量（全局上限护 Neo4j）**：跨项目并行、总并发受限——保留 slot 机制，默认从 1 提到可配的 N（Neo4j mem_limit 4g 下取 4）；
3. **无死锁、无 slot 浪费**：全程 try-lock，project 忙则释放已抢 slot 回退重试；
4. 两路径（legacy + incremental）都经此，incremental 的上游单参项目锁与本双参锁独立空间、冗余但无害。

## 非目标

- 不动 incremental 的上游项目锁 / heartbeat；
- 不改 Neo4j 单实例（分库分片是 Phase 1 P1-5）；
- 不启用增量分析（那是 P0-1）。

## 用户故事

- 作为用户，我分析我的 codeset 时，不再因为别人正在分析他们的 codeset 而排队；
- 作为运维，全局并发有可配上限,单实例 Neo4j 不会被 N 个大写入同时打爆。

## 影响范围

- `pkg/coordination/graph_write_limiter.go`（锁协议）；`internal/config`（maxSlots 默认 + 新 NS 配置）；`cmd/worker/main.go`（构造传 projectID 能力）；两个 Acquire 调用点传 projectID；compose `GRAPH_WRITE_MAX_CONCURRENCY`。无 schema、无 API 变更。

## 约束与风险（P 级）

- **最高风险**：同项目写入并发互毁（数据损坏）。缓解：per-project try-lock 保证同项目互斥；并发测试（同项目串行 / 跨项目并行 / 上限封顶）在真实 PG 验证；
- 死锁风险：全 try-lock + 释放-回退协议保证无死锁——设计定死协议，codex 不得改并发语义；
- 命名空间撞车：NS_PROJECT=42043 与全局 slot 42042、layout NS、incremental 单参锁均不撞（PG 单参/双参独立空间 + 不同 key1）。

## 验收标准

1. 并发测试（真实 PG）：同 projectID 两 goroutine → 第二个等待（串行）；不同 projectID → 并发放行；全局 slot 满 → 第 N+1 阻塞；
2. `go build` + coordination/worker 包测试绿；
3. 部署后跑两个不同 project 的分析，观测 `GraphWriteWaitDuration` / 日志——跨项目不再互相排队；同项目仍串行；
4. 单项目重复分析行为不变（图正确）。
