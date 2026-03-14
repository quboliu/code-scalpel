# 05 修改说明

## 文档信息

- Task ID: `202603100322-observability-worker-pool-metrics`
- 需求标题: 将 worker 池指标接入 observability 页面
- 日期: 2026-03-10

## 1. 改了什么

- 为 observability overview 增加 `worker_pools` 字段
- 后端新增按语言聚合 worker 池 metrics 的逻辑
- 前端 observability 页面新增 Worker Pools 卡片区
- 补充前端 API 类型与中英文文案

## 2. 为什么这么改

- 原来的 observability 页面只能看总量，不能直接判断各语言 worker 池状态
- worker 自动扩缩容已经上线后，页面必须能直观看到：
  - 当前池大小
  - 忙碌数
  - 目标值
  - 队列深度
- 采用结构化 `worker_pools` 比继续塞进通用 `metrics[]` 更适合页面展示

## 3. 改动文件清单

- [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/dto.go)
- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/service.go)
- [api.ts](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/api.ts)
- [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/observability/page.tsx)
- [i18n.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/i18n.tsx)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-observability-worker-pool-metrics/04-verification.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-observability-worker-pool-metrics/06-closure.md)

## 4. 配置 / 接口 / 数据变更

### 4.1 接口变更

- `GET /api/v1/observability/overview`
  - 返回体新增 `worker_pools`

### 4.2 配置变更

- 无

### 4.3 数据变更

- 无数据库变更

## 5. 风险与回滚

- 风险：
  - Prometheus 局部指标缺失时，某语言会显示 `available=false`
- 回滚方式：
  1. 回退 `worker_pools` DTO
  2. 回退 `collectWorkerPools()`
  3. 回退前端 worker pool 卡片
  4. 重建并重启 `server` 与 `frontend`

## 6. 已知限制

- 当前是“当前态”观测，不包含历史趋势
- Java / Rust 在 Prometheus 某些序列未就绪时，当前会降级为 `available=false`
- 页面还没有把 worker 池指标做成趋势图，只展示快照值
