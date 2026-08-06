# 03 方案设计

- **task-id**：202607060037-queue-test-coverage
- **分工**：测试计划（覆盖哪些行为）Claude 定；测试代码重活派 codex；组长 review 断言强度 + 真 PG 跑集成并发用例。

## 关键常量（断言依据）

`MaxAttempts=3`、`LockTimeout=10m`、`retryBaseDelay=30s`、`retryMaxDelay=10m`；error_class retryable/terminal（models.JobErrorClass*）；状态 pending/processing/success/failed。

## sqlite 用例（沿用现有 newTestDB sqlite 基座）

1. **Dequeue**：
   - 有 pending → 返回该 job，状态变 processing、attempts+1、locked_at 非空；
   - 多个 pending → 按 priority ASC, created_at ASC 选第一个；
   - language 过滤：只取该 language 的 job；
   - available_at 在未来（退避未到）→ 跳过、返回 nil；
   - attempts >= MaxAttempts 的 pending → 不取（Dequeue 的 query 已过滤）；
   - 无可取 → 返回 nil, nil。
2. **UpdateStatus**：success/failed 终态 + pending 带 retry backoff（available_at 按 attempts 指数退避、封顶 retryMaxDelay，已有 1 例可扩到多 attempts 断言退避递增+封顶）；error_class 写入。
3. **MarkSuccess / MarkFailed**：终态字段（completed_at、status、error_message）。
4. **Heartbeat**：locked_at 刷新。
5. **UpdateProgress**：progress 写入（边界 0/100）。
6. **PendingCount**：按 language 计数（含 available_at 过滤语义）。
7. **GetJob**：命中/不命中（ErrRecordNotFound）。
8. **jobAttempts**：读 attempts。
9. **RecoverStaleJobs**：locked_at 超 LockTimeout → attempts<Max 重置 pending / attempts>=Max 终结 failed；扩展现有归属过滤用例。

## 集成用例（`//go:build integration` + CS_TEST_STACK 护栏 + DSN env，仿 migrate/coordination 集成测试风格）

- **并发 Dequeue 防重派**：真 PG 里 seed N 个同 language pending job，M 个 goroutine 并发 Dequeue → 收集结果，断言**无同一 job 被两个 goroutine 取到**（SKIP LOCKED 保证），且取到数 = min(N, M)。这是 Dequeue 的核心正确性，sqlite 无 SKIP LOCKED 测不了。

## 兼容性/回滚

- 纯新增测试，无生产代码变更；回滚删测试文件。

## 验证方案

1. `go test ./pkg/queue/ -cover`（sqlite）覆盖率 vs 21.6% 明显上升、全绿；
2. `go test -tags=integration ./pkg/queue/ -race`（真 PG，组长跑）并发防重派用例绿；
3. 组长 review 断言强度（每个用例断真实字段/行为，非仅 err==nil）。
