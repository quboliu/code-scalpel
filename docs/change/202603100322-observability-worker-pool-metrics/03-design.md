# 03 方案设计

## 文档信息

- Task ID: `202603100322-observability-worker-pool-metrics`
- 需求标题: 将 worker 池指标接入 observability 页面
- 日期: 2026-03-10

## 1. 设计目标

- 在不改 observability 路由的前提下，把 worker 池状态接入页面

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 把 worker 池指标继续塞进 `metrics[]` | 改动少 | 前端语义差，不适合按语言展示 | 否 |
| B | 新增 `worker_pools[]` 结构化字段 | 语义清晰，便于页面卡片化 | 需要同步改前后端类型 | 是 |
| C | 新增独立 `/observability/workers` 接口 | 结构最清晰 | 扩大接口面，不必要 | 否 |

## 3. 最终方案

### 3.1 后端

- 在 [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/dto.go) 中新增：
  - `WorkerPoolSnapshot`
- 在 `OverviewResponse` 中新增：
  - `WorkerPools []WorkerPoolSnapshot`
- 在 [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/service.go) 中新增 `collectWorkerPools()`
- 固定按语言返回：
  - `go`
  - `java`
  - `rust`

### 3.2 Prometheus 查询

- 对每个语言分别查询：
  - `sum(codescalpel_worker_pool_size{language="<lang>"})`
  - `sum(codescalpel_worker_pool_busy{language="<lang>"})`
  - `sum(codescalpel_worker_pool_target{language="<lang>"})`
  - `sum(codescalpel_worker_job_queue_depth{language="<lang>"})`
- 若任一关键查询失败，则该语言标记为 `available=false`

### 3.3 前端

- 在 [api.ts](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/api.ts) 增加 `ObservabilityWorkerPool`
- 在 observability 页面新增一块 “Worker Pools” 区域
- 每个语言一个卡片，展示：
  - pool size
  - busy
  - target
  - queue depth
  - availability badge

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 后端 DTO | `worker_pools` | observability 返回新字段 |
| 后端聚合 | `collectWorkerPools()` | 从 Prometheus 查询 worker 池指标 |
| 前端类型 | `ObservabilityWorkerPool` | 同步响应结构 |
| 前端 UI | worker pool cards | 页面新增一块按语言卡片 |
| 文案 | observability i18n | 新增标题和字段文案 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- `GET /api/v1/observability/overview`
  - 返回体新增 `worker_pools`

### 5.2 数据结构变更

- 无数据库变更

### 5.3 配置变更

- 无新增配置

## 6. 兼容性影响

- 前端和后端需要同时发布
- 旧页面不会受影响，因为这是当前仓库内联动改动

## 7. 回滚方案

1. 回退 observability DTO 的 `worker_pools`
2. 回退后端 `collectWorkerPools()`
3. 回退前端 worker pool 展示区
4. 重建并重启 `server` 与 `frontend`

## 8. 验证方案

- 编译通过：
  - Go observability 相关包
  - 前端构建
- `GET /api/v1/observability/overview` 可看到 `worker_pools`
- `/observability` 页面可看到 worker pool 卡片
- 至少 Go worker 池实际值与 `/metrics` 一致

## 9. 设计结论

采用“在 overview 中新增结构化 `worker_pools` 字段，并在页面中按语言卡片展示”的方案。
