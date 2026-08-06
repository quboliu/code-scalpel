# 03 方案设计

## 候选方案对比

### 方案 A：split reaper into requeue + fail-exhausted（推荐，已实施）

`RecoverStaleJobs` 内部跑两个 UPDATE：
1. `attempts < MaxAttempts AND stale` → 重置回 pending（保留旧语义）
2. `attempts >= MaxAttempts AND stale` → 标 `failed`，写 `error_message` + `completed_at`

签名从 `(int, error)` 改为 `(requeued int, failed int, error)`，调用方一并更新。

**优点**：
- 改动局部、语义清晰
- 不动 `Dequeue` 行为，不引入 race
- failed job 保留 `attempts` / `completed_at`，方便事后排查

**缺点**：
- 调用方需更新签名（仅 worker.go 一处）

### 方案 B：Dequeue 主动认领 limbo

让 `Dequeue` 也认 `status='processing' AND locked_at < stale AND attempts < Max` 的 job。

**否决**：把"清理"逻辑混进"消费"逻辑，违反职责单一；且认领后 attempts 会再增一次，对"已达上限的真 limbo"反而越退越乱。

### 方案 C：直接放宽 MaxAttempts

提高 MaxAttempts 到 10 或无限。

**否决**：治标不治本——失败原因如果是 OOM 或代码 bug，无限重试只会反复消耗资源。

## 最终方案

采用方案 A。

## 变更点

### `pkg/queue/postgres_queue.go`

```go
func (q *Queue) RecoverStaleJobs(ctx context.Context) (int, int, error) {
    staleTime := time.Now().Add(-LockTimeout)

    requeue := q.db.WithContext(ctx).Model(&models.Job{}).
        Where("status = ?", models.JobStatusProcessing).
        Where("locked_at < ?", staleTime).
        Where("attempts < ?", MaxAttempts).
        Updates(map[string]interface{}{
            "status":    models.JobStatusPending,
            "locked_at": nil,
        })
    // ...
    fail := q.db.WithContext(ctx).Model(&models.Job{}).
        Where("status = ?", models.JobStatusProcessing).
        Where("locked_at < ?", staleTime).
        Where("attempts >= ?", MaxAttempts).
        Updates(map[string]interface{}{
            "status":        models.JobStatusFailed,
            "locked_at":     nil,
            "completed_at":  now,
            "error_message": "lock timeout reached after max attempts; worker likely crashed mid-job",
        })
    return int(requeue.RowsAffected), int(fail.RowsAffected), nil
}
```

### `pkg/worker/worker.go::runRecoveryLoop`

```go
requeued, failed, err := w.queue.RecoverStaleJobs(ctx)
if err != nil {
    w.logger.Error("failed to recover stale jobs", "error", err)
} else if requeued > 0 || failed > 0 {
    w.logger.Info("recovered stale jobs",
        "requeued", requeued,
        "failed_exhausted", failed)
}
```

## 接口/数据结构变更

- `Queue.RecoverStaleJobs` 返回值从 `(int, error)` 改为 `(int, int, error)`——内部 API，仅 1 个调用方
- `jobs` 表无 schema 变更
- 协议/proto 无变更

## 兼容性

- 旧的 stuck job 一旦被新 reaper 扫到会立刻被标 failed，UI 看到状态变化属于预期修复行为
- 没有跨服务接口变更，不需要灰度

## 回滚

```bash
git revert <reaper-fix-commit>
docker compose build worker
docker compose up -d --force-recreate worker worker-java-runtime worker-rust-runtime generation-worker
```

回滚后会恢复"limbo job 永远不退出"的旧 bug，但不会产生数据损坏。

## 验证方案（与 prometheus 性能验证合并）

1. **编译验证**：`go build ./pkg/queue/... ./pkg/worker/...` 通过
2. **症状级验证**：
   - 重置 prometheus job：`UPDATE jobs SET status='pending', attempts=0, locked_at=NULL, ...`
   - rebuild + force-recreate 全部 4 个 worker 容器
   - 用 Monitor 工具每 5s 抓取 `(status, attempts, progress, CPU, mem)`，直到 terminal 状态
   - 落盘到 04-verification.md
3. **断言**：
   - prometheus job 必须到 terminal（success/failed），不允许再次卡 limbo
   - 如 success：记录端到端耗时 + 各 stage 耗时（从 prometheus 容器拉 `analysis_stage_duration_seconds`）
   - 如 failed：记录 error_message + 资源峰值，作为下一步性能优化的输入
