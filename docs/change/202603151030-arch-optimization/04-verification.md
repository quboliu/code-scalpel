# 验证说明

## 构建验证

```
$ go build ./...
# 无错误，编译通过
```

## 测试验证

```
$ go test ./...
ok   github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang  0.002s
ok   github.com/quboliu/code-scalpel/backend/pkg/rag              0.008s
# 所有现有测试通过，无回归
```

## 逻辑验证

### 1. 队列通知链路
- API 创建 Job → `job/service.go` 调用 `q.NotifyJobReady(ctx, language)` → PostgreSQL `pg_notify('job_ready_go', jobID)`
- Worker 的 `Listener.listenLoop` 在后台 `LISTEN job_ready_go` → 收到通知后关闭 broadcast channel → 所有 `workerLoop` 中等待的 goroutine 被唤醒
- 兜底：30s 超时后 workerLoop 也会重新轮询

### 2. 缓存失效链路
- Worker 完成任务 → `processNextJob` 调用 `q.NotifyJobCompleted(ctx, projectID)` → PostgreSQL `pg_notify('job_completed', projectID)`
- API Server 的 `PayloadListener.Listen` 在后台 `LISTEN job_completed` → 收到通知后调用 `InvalidateProjectCaches(projectID)` → 清除该项目所有内存缓存
- 兜底：即使通知丢失，TTL 仍然会在 2-10 分钟内自动失效

### 3. 降级验证
- 若 PostgreSQL 连接失败，`Listener.listenOnce` 打印 warn 日志后 2s 重试
- Worker 在 LISTEN 不可用时通过 30s `time.After` 超时回退到轮询
- 所有改动向后兼容，不传 Listener 即可完全回退

### 4. 并发安全
- `Listener` 使用广播模式（close-and-replace channel），多个 Worker goroutine 可同时等待
- `InvalidateProjectCaches` 持有 `s.mu` 锁，与现有缓存读写锁一致
