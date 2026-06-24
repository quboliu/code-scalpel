# 现状分析

## 文档信息

- Task ID: 202605240416-task-services-i18n-completion
- 日期: 2026-05-24

## 当前功能实现位置

- 页面入口: `web/app/src/app/(dashboard)/tasks/services/page.tsx`
- i18n 字典: `web/app/src/lib/i18n.tsx`
- API 类型: `web/app/src/lib/api.ts`
- 后端观测数据聚合: `pkg/api/observability/service.go`
- 后端 DTO: `pkg/api/observability/dto.go`

## 关键代码路径

1. 页面通过 React Query 调用 `api.observability.get()`。
2. `api.observability.get()` 请求 `/observability/overview`。
3. 后端 `Service.GetOverview` 聚合 services、metrics、worker_pools、links。
4. 前端 `TasksServicesPage` 直接渲染 `service.name`、`service.status`、`service.detail`、`link.label`、`link.description`、`metric.label`、`metric.unit`。

## 数据流与调用链

```text
/tasks/services 页面
  -> api.observability.get()
  -> GET /observability/overview
  -> pkg/api/observability.Service.GetOverview
  -> collectServiceStatuses / collectMetricSnapshots / collectWorkerPools / links
  -> 页面直接展示 API 返回文本
```

## 已知问题

- `service.detail` 直接展示后端英文，例如 `Current request served by API server`。
- `service.status` 直接展示机器值 `up`、`degraded`、`down`、`unknown`。
- `link.description` 直接展示英文说明。
- `metric.label` 与部分 `metric.unit` 直接展示英文。
- 当前页面已有部分标题和按钮使用 `t(...)`，但数据驱动字段没有本地化。

## 相关模块、接口、配置、表结构

- 相关接口: `/observability/overview`
- 相关字段:
  - `ServiceStatus.key/name/status/detail/port`
  - `MetricSnapshot.key/label/unit/query/available`
  - `QuickLink.label/description/port/path`
- 本次不涉及配置和数据库表结构。

## 可能受影响的上下游

- `/tasks/services` 页面直接受影响。
- `/tasks` 总览页只使用 summary service name/status，本次不改其行为。
- 后端观测接口继续保持英文和机器字段，不影响 API 调用方。

## 复现与证据

- `curl -I http://192.168.67.3:3000/tasks/services` 返回 200，页面可访问。
- `curl http://192.168.67.3:8080/api/v1/observability/overview` 未带 token 返回 `Authorization header is required`，说明接口需要登录态；页面症状来自已登录浏览器中的客户端请求。
- 代码证据显示 `pkg/api/observability/service.go` 返回 `Current request served by API server`，而 `TasksServicesPage` 直接渲染 `service.detail`，与用户症状一致。

## 候选根因假设

1. 如果根因是页面直接渲染 API 英文字段，那么加入 key/status/detail/metric/link 的展示层翻译后，中文 locale 下英文泄漏会消失。
2. 如果根因是语言状态没有传入页面，那么页面标题和按钮也会不随语言变化；现状中这些文本已经使用 `t(...)`，该假设优先级较低。
3. 如果根因是后端应该按语言返回中文，那么需要 API 接收 locale；但当前系统 i18n 主要在前端，且改 API 会扩大风险。

当前最符合证据的是假设 1。
