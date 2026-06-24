# 修改说明

## 改了什么

利用 PostgreSQL 原生 LISTEN/NOTIFY 机制，消除了两个核心延迟瓶颈：
1. Worker 任务等待从 5s 轮询降至事件驱动（亚秒级响应）
2. API 缓存失效从 TTL 等待（最长 10min）降至 Worker 完成后即时通知

## 为什么这么改

- PostgreSQL 已有原生 LISTEN/NOTIFY 能力，零新依赖即可解决核心问题
- 评估后认为 Redis 在当前单实例部署规模下不必要，PostgreSQL 方案更轻量

## 改动文件

| 文件 | 变更 |
|------|------|
| `pkg/queue/listener.go` | **新增**：PostgreSQL LISTEN 封装，含 `Listener`（广播模式）和 `PayloadListener`（payload 回调模式） |
| `pkg/queue/postgres_queue.go` | **修改**：新增 `NotifyJobReady`、`NotifyJobCompleted` 方法（pg_notify 封装） |
| `pkg/worker/worker.go` | **修改**：新增 `queueListener` 字段，`waitForWork` 使用 LISTEN 通知替代轮询；任务完成后发 `NotifyJobCompleted` |
| `pkg/api/graph/service.go` | **修改**：新增 `InvalidateProjectCaches`、`SubscribeCacheInvalidation` 方法 |
| `pkg/api/job/service.go` | **修改**：Job 创建后调用 `NotifyJobReady` 通知 Worker |
| `pkg/api/router.go` | **修改**：`StartBackgroundTasks` 中启动缓存失效监听 |
| `cmd/worker/main.go` | **修改**：创建并启动 `queue.Listener`，传入 Worker |
| `go.mod` | **修改**：`pgx/v5` 从 indirect 提升为 direct 依赖 |

## 配置变更

无新增配置项。使用现有 `DatabaseConfig.DSN()` 建立 LISTEN 连接。

## 接口变更

无 API 接口变更。

## 回滚预案

不传入 `QueueListener` 即可回退到纯轮询模式，所有改动向后兼容。

## 已知限制

- LISTEN 需要独立 PostgreSQL 连接（每个 Listener 一个），增加少量连接数
- pg_notify payload 限制 8000 字节（仅传 UUID，远低于限制）
- 当前每种语言的 Worker 共享一个 Listener 连接，若需极高并发可扩展为多连接
