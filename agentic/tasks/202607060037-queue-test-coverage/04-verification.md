# 04 部署与验证

- **task-id**：202607060037-queue-test-coverage

## 覆盖率与测试

| 项 | 结果 |
| --- | --- |
| `go test ./pkg/queue/ -cover`（sqlite 用例） | **覆盖率 21.6% → 42.3%**（近翻倍），全绿 |
| 生产代码改动 | **零**（只 postgres_queue_test.go + 新集成测试文件；SKIP LOCKED 剥离靠测试侧 sqliteLockCompatPool 包装 gorm.ConnPool，生产 Dequeue 查询不变、查询逻辑仍被测） |
| **真 PG 并发防重派**（组长跑，一次性 pgvector + CS_TEST_STACK 护栏 + -race） | `TestConcurrentDequeueDoesNotDispatchSameJobTwice` PASS——N=20 job / M=8 goroutine 并发 Dequeue，无重复 id、全部取完 → **SKIP LOCKED 无双派得证** |

## 组长 review 断言强度

抽查 Dequeue 用例：断 status=processing、attempts 1→2、locked_at 非空**且落在 before/after 时间窗内**、started_at 非空——真断字段/状态/时间关系，非仅 err==nil。RecoverStaleJobs、UpdateStatus 退避（多 attempts 递增+封顶）等同样断真实行为。测试有意义。

## 覆盖行为

Dequeue（优先级+FIFO/language 过滤/available_at 未到跳过/attempts>=Max 不取/无 job 返回 nil/取到后状态转换）、UpdateStatus 各态+退避、MarkSuccess/MarkFailed、Heartbeat、UpdateProgress、PendingCount、GetJob、jobAttempts、RecoverStaleJobs（超时重置/终结）+ 真 PG 并发。
