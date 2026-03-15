# 现状分析：架构优化

## 当前实现

### 1. 任务队列 (`pkg/queue/postgres_queue.go`)
- 基于 `SELECT ... FOR UPDATE SKIP LOCKED` 的可靠任务队列
- Worker 在 `workerLoop` 中无任务时 `time.After(5s)` 等待后重新轮询
- 无事件通知，新任务入队后需等待下次轮询周期

### 2. Worker 轮询循环 (`pkg/worker/worker.go:414-443`)
```go
func (w *Worker) workerLoop(ctx context.Context, pw *pooledWorker) {
    for {
        processed, err := w.processNextJob(ctx)
        if processed { continue }
        select {
        case <-time.After(PollInterval):  // 5s 硬等待
        }
    }
}
```

### 3. 缓存管理 (`pkg/api/graph/service.go`)
- 5 种内存缓存，全部基于 TTL 失效
- `singleflight.Group` 防止并发重建
- Worker 完成任务后 API 无法感知，需等待 TTL 过期

### 4. 任务完成后的处理
- Worker 调用 `queue.MarkSuccess()` 更新数据库状态
- 调用 `triggerInsightsPrebuild()` 在 Worker 进程内预构建
- API Server 无任何通知

## 延迟分析

```
提交任务 → [0-5s 轮询等待] → Worker 开始处理 → 分析完成 →
[0-10min TTL 等待] → API 缓存过期 → 用户看到新数据
```

端到端最差延迟：分析时间 + 5s + 10min
