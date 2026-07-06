# 02 现状分析

- **task-id**：202607060037-queue-test-coverage
- **需求标题**：提升 `pkg/queue` 测试覆盖率
- **日期**：2026-07-06
- **负责人**：Codex

## 当前实现位置

| 文件 | 作用 | 本次是否改动 |
| --- | --- | --- |
| `pkg/queue/postgres_queue.go` | 队列生产实现：Dequeue、UpdateStatus、RecoverStaleJobs、PendingCount、GetJob 等 | 否 |
| `pkg/queue/postgres_queue_test.go` | 现有 sqlite 单元测试基座与少量状态测试 | 是，仅补测试 |
| `pkg/queue/postgres_queue_integration_test.go` | 真 PG 并发 Dequeue 集成测试 | 是，新增 |
| `internal/models/job.go` | Job 状态、类型、字段定义 | 否 |

## 当前调用链

```text
worker / processor
  -> queue.New(db)
  -> Dequeue / UpdateStatus / MarkSuccess / MarkFailed / Heartbeat / RecoverStaleJobs
  -> jobs 表状态字段
```

## 当前实现机制

- `Dequeue` 用原始 SQL 查询 `pending` 作业，按 `priority ASC, created_at ASC` 排序，并在同一事务内更新为 `processing`、递增 `attempts`、写入 `locked_at` / `started_at`。
- `UpdateStatus` 负责终态完成时间、清锁，以及 pending 重试退避；退避常量为 `retryBaseDelay=30s`、`retryMaxDelay=10m`。
- `RecoverStaleJobs` 只处理超出 `LockTimeout=10m` 的 `processing` 作业，未达尝试上限则回到 `pending`，达到上限则失败终结。
- `PendingCount` 只统计指定语言、可用时间已到、尝试次数未耗尽的 pending 作业。

## 已知问题与约束

- sqlite 不支持 PostgreSQL 的 `FOR UPDATE SKIP LOCKED` 语法；本次 sqlite 单元测试用测试侧连接池包装仅移除此锁语句，以覆盖 Dequeue 的筛选、排序和状态变更。真实并发锁语义由新增 `integration` build tag 的 PG 用例覆盖。
- 生产代码不得修改；本次已确认 `pkg/queue/postgres_queue.go` 无 diff。
- 集成测试需要真 PG 沙箱和 `CS_TEST_STACK=1`、`CS_QUEUE_TEST_DSN`，本轮不启动 Docker，不实际连接 PG。

## 现状结论

当前测试覆盖率基线为 21.6%，覆盖面主要集中在 `RecoverStaleJobs` 归属过滤和 pending retry backoff。主要缺口是 Dequeue 状态机、终态标记、心跳、进度、计数、查询和僵尸恢复分支。按 03 方案补测试即可提升覆盖率，不需要生产代码变更。
