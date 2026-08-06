# 02 现状分析

- **task-id**：202607052214-per-project-graph-write-lock

## 现有锁

- `pkg/coordination/graph_write_limiter.go`：`Acquire(ctx)` 无 projectID；slot 循环 0..maxSlots-1，`pg_try_advisory_lock(namespace=42042, slot)`；`maxSlots=1`（config `GRAPH_WRITE_MAX_CONCURRENCY` default 1）→ 全局串行。Release：`pg_advisory_unlock(ns, slot)` + conn.Close。
- 调用点两处：`worker.go:1221`（legacy executeJob，**无项目锁**）、`incremental_executor.go:560`（incremental，**上游已持单参项目锁**）。两处均有 `job.ProjectID`。

## 关键事实

- legacy 路径（默认）：maxSlots=1 是同项目串行的**唯一守卫**；
- incremental 路径：`acquireProjectLockForRun` 单参 `pg_advisory_lock(fnv64(projectID))` 已串行整个 run；
- 命名空间现状：全局 slot 双参(42042,slot)、layout 双参(layoutLockNamespace,key)、incremental 单参(fnv64)。新 per-project 图写锁用双参(42043,fnv32)不撞。
- metric：`GraphWriteWaitDuration{language}`、`GraphWriteSlotsHeld{language}` 已有，保留。

## 配置

- `GraphWriteMaxConcurrency` env `GRAPH_WRITE_MAX_CONCURRENCY` default 1；`GraphWriteLockNamespace` 42042；`GraphWriteLockPollInterval` 1s。compose 各 worker 显式设 `GRAPH_WRITE_MAX_CONCURRENCY=1`。
