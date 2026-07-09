# 02 现状分析

## 文档信息

- Task ID: 202607070407-observability-repository-seam
- 需求标题: Observability 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 构造 `observability.NewService(r.db, ...)`。
- 关键服务: `pkg/api/observability/service.go`。
- 关键页面: 无直接前端改动。
- 配置位置: `config.ObservabilityConfig` 仍由 Service 使用。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/observability/repository.go` | 已评审的 Repository 契约与行类型 | 否 |
| `pkg/api/observability/service.go` | 观测概览、agent、profile card、健康检查聚合 | 是 |
| `pkg/api/observability/timeseries.go` | 时序聚合查询与桶计算 | 是 |
| `pkg/api/observability/repository_gorm.go` | 待新增 GORM Repository 实现 | 是 |
| `pkg/api/router.go` | wire observability service | 是 |
| `pkg/api/observability/service_health_test.go` | 健康探针 nil 行为测试 | 视调用点保持 |
| `pkg/api/observability/timeseries_test.go` | 时序聚合 sqlite 测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP handler / router
  -> observability.Service
  -> s.db.WithContext(ctx) GORM query
  -> models / database
```

### 2.2 关键调用说明

- `GetOverview` 聚合 jobs、generation、projects、service statuses、metrics 和 worker pools。
- `GetSummary` 聚合 summary、generation、agent brief、profile card brief 和服务状态。
- `GetAgent` / `collectAgentData` 直接查询 agent sessions 和 agent steps。
- `GetProfileCards` 通过 profile card base query 多次派生统计和列表查询。
- `Timeseries` 直接查询 sessions/jobs/routine runs/generation runs，再在 Go 侧按天分桶。

## 3. 当前实现机制

### 3.1 功能行为

- Service 同时负责业务聚合、Prometheus HTTP 查询、健康探针调用和 GORM 查询。
- 数据权限通过 `assets.ScopeFor(...).Visible(userID).Gorm()` 注入 GORM scope。

### 3.2 关键逻辑

- profile card stale 统计和 stale 列表使用不同 COALESCE 列表，必须保留。
- `collectWorkflowPatterns` 现有 GORM `Scan` 不检查 `.Error`，必须保留错误吞掉语义。
- `collectAgentBrief` 用三条近似但独立的 GORM 查询链计算 total、active/success 和 token sum。

### 3.3 已有保护/约束

- 测试覆盖健康探针 typed nil 处理。
- 时序测试覆盖日期范围钳制、失败统计、token 统计和窗口外数据排除。

## 4. 已知问题

- 本次不修复既有 profile card COALESCE 差异。
- 本次不修复 `collectWorkflowPatterns` 忽略 DB 错误的既有行为。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `observability` 包内 repository seam。

### 5.2 相关接口

- Go 内部接口 `Repository` 已存在，签名视为最终契约。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 涉及只读查询表: `projects`、`jobs`、`generation_runs`、`generation_artifacts`、`project_space_profile_jobs`、`agent_sessions`、`agent_steps`、`routine_runs`。

## 6. 上下游影响

### 6.1 上游依赖

- router 需要传入 `observability.NewGormRepository(r.db)`。

### 6.2 下游影响

- handler 和 DTO 不变，下游 HTTP 响应不应变化。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，Service 仍直接依赖 `*gorm.DB`。
- 主要缺口: 缺少 GORM Repository 实现，Service 尚未改为依赖接口。
- 后续设计重点: 机械迁移查询链，保持行为和错误处理完全一致。
