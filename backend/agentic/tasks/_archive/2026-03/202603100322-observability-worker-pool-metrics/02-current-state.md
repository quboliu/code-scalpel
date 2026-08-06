# 02 现状分析

## 文档信息

- Task ID: `202603100322-observability-worker-pool-metrics`
- 需求标题: 将 worker 池指标接入 observability 页面
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [dto.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/dto.go) | observability API 返回结构 |
| [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/service.go) | 聚合 jobs / services / metrics |
| [api.ts](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/api.ts) | 前端 observability 类型定义 |
| [page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/(dashboard)/observability/page.tsx) | observability 页面展示 |
| [i18n.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/lib/i18n.tsx) | 页面文案 |

## 2. 当前调用链

```text
web/app observability page
  -> api.observability.get()
  -> GET /api/v1/observability/overview
  -> observability.Service.GetOverview()
  -> collectJobData()
  -> collectServiceStatuses()
  -> collectMetricSnapshots()
```

## 3. 当前实现机制

- 页面当前分为：
  - summary
  - service health
  - quick links
  - derived metrics
  - job distribution
  - stalled / recent jobs
- 后端 metrics 只返回一个扁平 `[]MetricSnapshot`
- worker 池 metrics 虽然已进入 Prometheus，但没有独立结构化返回

## 4. 已知问题

- 无法直接按语言观察 worker 池：
  - pool size
  - busy
  - target
  - queue depth
- 页面只能看到“总 jobs in progress / 总 queue depth”，缺少 worker runtime 维度
- 真实 autoscaling 是否生效，当前仍需要手查 Prometheus 或 `/metrics`

## 5. 与本次相关的上下游

### 5.1 上游

- Prometheus 已抓取 worker 指标
- worker metrics 名称已经稳定

### 5.2 下游

- observability 页面 UI
- 运维排查流程
- 高并发与 worker 吞吐调优流程

## 6. 现状结论

当前最合适的改法不是把 worker 池指标继续塞进通用 metrics 列表，而是为 observability 新增一块结构化 `worker_pools` 数据，让前端按语言卡片展示。
