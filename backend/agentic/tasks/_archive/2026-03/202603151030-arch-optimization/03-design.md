# 方案设计：基于 PostgreSQL LISTEN/NOTIFY 的架构优化

## 方案概述

利用 PostgreSQL 原生 LISTEN/NOTIFY 解决两个核心延迟问题，零新依赖。

## 通知通道设计

| 通道名 | 触发时机 | Payload | 消费者 |
|--------|---------|---------|--------|
| `job_ready:<language>` | 新任务入队 | jobID | Worker |
| `job_completed` | 任务完成 | projectID | API Server |

## 变更点

### 1. `pkg/queue/postgres_queue.go` — 入队时通知

在现有 `Dequeue` 流程外新增：
- `NotifyJobReady(ctx, language)` 方法：执行 `SELECT pg_notify('job_ready:' || $1, $2)`
- 由 API 调用方在创建 Job 后调用（API 侧入队处触发）

### 2. `pkg/queue/listener.go` — 新文件，LISTEN 封装

- `Listener` 结构体：持有独立 `*sql.DB` 连接
- `WaitForNotify(ctx, timeout) bool`：监听通知，收到返回 true，超时返回 false
- 内部使用 `pgx` 的 `Conn.WaitForNotification` 或 `lib/pq` 的 Listener
- 连接断开时自动重连

### 3. `pkg/worker/worker.go` — 通知驱动轮询

- `Worker` 新增可选 `queueListener *queue.Listener` 字段
- `workerLoop` 中无任务时：若 listener 可用，调用 `WaitForNotify(ctx, 30s)` 替代 `time.After(5s)`
- 30s 超时兜底确保不会永久阻塞
- 任务完成后调用 `queue.NotifyJobCompleted(ctx, projectID)`

### 4. `pkg/api/graph/service.go` — 缓存主动失效

- 新增 `InvalidateProjectCaches(projectID string)` 方法：清除该项目所有缓存
- 新增 `SubscribeCacheInvalidation(ctx, db)` 方法：启动 goroutine 监听 `job_completed` 通知

### 5. 入口文件

- `cmd/worker/main.go`：创建 Listener 传入 Worker
- `cmd/server/main.go`：启动缓存失效监听

## 不变的部分

- 队列核心 Dequeue/MarkSuccess 逻辑不变
- 限流器不变（内存方案当前够用）
- API 接口不变
- docker-compose 不变（PostgreSQL 已原生支持 LISTEN/NOTIFY）

## 回滚方案

不传入 Listener 即可回退到纯轮询模式，改动完全向后兼容。
