# 01 需求分析

- **task-id**：202607060037-queue-test-coverage
- **级别**：A（补测试，不改生产代码；低风险）
- **来源**：架构评审「测试执行 C-（floor 28%）」、路线图 **P0-5**（测试爬坡）。

## 背景

`pkg/queue`（Postgres 作业队列——job 分发/重试/退避/僵尸恢复/SKIP LOCKED）是关键基础设施，但覆盖率仅 **21.6%**。现有测试只覆盖 RecoverStaleJobs 归属过滤 + UpdateStatus retry backoff 两处；Dequeue、MarkSuccess/MarkFailed、Heartbeat、UpdateProgress、PendingCount、GetJob、jobAttempts、RecoverStaleJobs 的完整状态机均无测试。P0-1 的 Bug B（重试不幂等）正是这块状态机出的问题——加测试有真实抓 bug 价值。

## 目标

把 `pkg/queue` 覆盖率显著提升，覆盖作业生命周期状态机的关键行为：单机正确性用 sqlite（沿用现有测试基座）；并发防重派（SKIP LOCKED）用真 PG 集成测试（CS_TEST_STACK 护栏）。

## 非目标

- 不改生产队列代码（纯补测试）；若测试揭出真 bug，另开修复任务（同 P0-1 处理方式）；
- 不追求 100%（LISTEN/NOTIFY 的 Notify* 是 fire-and-forget，覆盖到不报错即可）。

## 影响范围

- `pkg/queue/postgres_queue_test.go`（补 sqlite 用例）+ 新增 `postgres_queue_integration_test.go`（`//go:build integration`，并发 Dequeue）。无生产代码变更。

## 验收标准

1. sqlite 用例覆盖：Dequeue（优先级+FIFO 选取、标 processing、attempts+1、locked_at、language 过滤、available_at 未到跳过、无 job 返回 nil）、UpdateStatus 各态、MarkSuccess/MarkFailed、Heartbeat、UpdateProgress、PendingCount、GetJob、jobAttempts、RecoverStaleJobs（超时→未达上限重置 pending / 达上限终结 failed）；
2. 集成用例（真 PG）：两 goroutine 并发 Dequeue 同 language → 各得**不同** job、无双派（SKIP LOCKED 生效）；
3. `go test ./pkg/queue/ -cover` 覆盖率较 21.6% 明显上升；测试全绿（含真 PG 集成）；
4. 测试有意义（断言真实行为，非走过场）——组长 review。
