# 03 方案设计（P 级，含风险/回滚/灰度/监控）

- **task-id**：202607052214-per-project-graph-write-lock
- **分工**：锁协议（并发语义正确性 = 红线）由 Claude 定死于本文档，codex **严格照实现不得改并发语义**；Claude 逐行 review 热路径 + 真实 PG 并发测试亲验。

## 锁协议定稿（codex 一字不改地实现）

`GraphWriteLimiter` 每次 `Acquire(ctx, projectID uuid.UUID)` 拿一个 permit，permit 同时持**全局 slot 锁**与**per-project 锁**（同一 conn，PG 一个 session 可持多把 advisory lock）。

**常量**：
- `globalNamespace int64 = 42042`（沿用现值，全局 slot 用）；
- `projectNamespace int64 = 42043`（新增，per-project 用；与全局 slot、layout NS、incremental 单参锁均不撞——PG 双参 `(int4,int4)` 独立于单参 `(bigint)`，且 key1 不同）；
- `projectKey(projectID) int32 = int32(fnv32a(projectID[:]))`（32 位截断，因 PG 双参 key 是 int4）。

**Acquire 协议（全 try-lock，无阻塞持有，无死锁，无 slot 浪费）**：
```
loop:
  conn = db.Conn(ctx)                                  // 专用连接
  slot = -1
  for s in 0..maxSlots-1:                              // 抢一个全局 slot
      if pg_try_advisory_lock(globalNamespace, s) on conn: slot = s; break
  if slot == -1:                                       // 全局满
      conn.Close(); wait(pollInterval or ctx.Done); continue
  // 已持 slot，再 try per-project（非阻塞）
  if not pg_try_advisory_lock(projectNamespace, projectKey(projectID)) on conn:
      pg_advisory_unlock(globalNamespace, slot) on conn   // 释放 slot（不浪费）
      conn.Close(); wait(pollInterval or ctx.Done); continue  // 该项目正被写，回退重试
  return permit{conn, slot, projectKey}                // 两把都到手
```

**Release（LIFO：先 project 后 slot，同 conn，最后 Close）**：
```
pg_advisory_unlock(projectNamespace, projectKey) on conn
pg_advisory_unlock(globalNamespace, slot) on conn
conn.Close()
```

**为何无死锁**：全部 `pg_try_advisory_lock`（非阻塞），没有「持 A 等 B」的阻塞环；project 抢不到就**主动释放已持的 slot** 再回退，不会出现「持 slot 等 project、别人持 project 等 slot」的经典环。
**为何同项目串行**：两个 worker 写同一 project → projectKey 相同 → 第二个 try-project 恒失败 → 释放 slot 回退轮询，直到第一个 Release。
**为何跨项目并行**：不同 projectKey 各自成锁，仅受 maxSlots 全局上限约束。

## 变更点

1. `graph_write_limiter.go`：`Acquire` 签名加 `projectID uuid.UUID`；permit 加 `projectKey int32`；实现上述协议；`NewGraphWriteLimiter` 加 `projectNamespace int64` 参数；加 `fnv32a` key 派生（`hash/fnv`）；
2. `internal/config/config.go`：`GraphWriteMaxConcurrency` envDefault `1 → 4`；新增 `GraphWriteProjectLockNamespace int64 env:"GRAPH_WRITE_PROJECT_LOCK_NAMESPACE" envDefault:"42043"`；
3. `cmd/worker/main.go`：`NewGraphWriteLimiter` 传新 namespace；
4. 两个 Acquire 调用点（`worker.go:1221`、`incremental_executor.go:560`）：传 `job.ProjectID`；
5. compose：`GRAPH_WRITE_MAX_CONCURRENCY` 各 worker 从 1 → 4（或删除该 env 让 default 生效——**codex 保留 env 行改值 4**，显式可见）；
6. 测试：`graph_write_limiter_test.go` 并发用例（见验证）。

## 候选对比

| 决策 | 选定 | 弃选理由 |
| --- | --- | --- |
| 简单调大 maxSlots | ❌ | legacy 路径无项目锁，调大会让同项目写入并发互毁（删边+重建相位） |
| per-project 阻塞锁 `pg_advisory_lock` | ❌ | 与全局 slot 组合易死锁 / slot 浪费 |
| **per-project try + 释放回退 + 全局 slot 上限**（选定） | ✅ | 无死锁、无浪费、两关注点分离、两路径统一 |
| maxSlots 默认值 | 4 | Neo4j mem_limit 4g、单批 10k 行有界，4 并发保守安全；可配 |

## 风险评估（P 级）

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| 同项目并发写入 → 图损坏 | 高 | per-project try-lock 保证互斥；并发测试真实 PG 验证同项目串行 |
| 死锁 | 中 | 全 try-lock + 释放回退协议（本文定死）；review 确认 codex 未改协议 |
| Neo4j 被 N 并发打爆 | 中 | maxSlots 可配、默认 4 保守；监控 GraphWriteWaitDuration |
| 命名空间撞车 | 低 | 42043 独立；PG 单/双参锁空间独立 |
| projectKey 32 位碰撞 | 低 | fnv32a 均匀；碰撞仅导致两个不同项目**偶发**互斥（多串行一点，不损正确性，永不并发互毁） |

## 回滚方案

- 配置回滚：`GRAPH_WRITE_MAX_CONCURRENCY=1`（退回全局串行，行为等价旧默认）；
- 代码回滚：revert 单 commit；无 schema/数据变更。

## 灰度/监控

- 单机无灰度；部署后观测 `GraphWriteWaitDuration`（跨项目等待应降）、`GraphWriteSlotsHeld`；
- 监控点：同项目重复分析图正确性（抽查节点/边计数稳定）。

## 验证方案

1. `graph_write_limiter_test.go` 真实 PG（一次性 pgvector 容器，`CS_TEST_STACK` 护栏）：
   - 同 projectID 两 Acquire → 第二个在第一个 Release 前拿不到（串行）；
   - 不同 projectID 两 Acquire（maxSlots≥2）→ 都拿到（并行）；
   - maxSlots=1 时不同 projectID → 第二个等待（全局上限生效）；
   - Release 后锁真正释放（pg 无残留）；
2. `go build ./...` + `go test ./pkg/coordination/... ./pkg/worker/... -race`；
3. 部署主栈（worker maxSlots=4）→ 跑两个不同 project 分析 → 日志观测跨项目不排队、同项目串行。
