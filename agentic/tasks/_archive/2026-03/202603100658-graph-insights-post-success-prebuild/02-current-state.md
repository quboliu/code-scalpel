# 02 现状分析

## 文档信息

- Task ID: `202603100658-graph-insights-post-success-prebuild`
- 需求标题: 图谱洞察成功后预构建优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/worker/worker.go`
- 关键服务: `pkg/api/graph/service.go`
- 配置位置: `internal/config/config.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/worker/worker.go` | analysis job 主执行链路 | 是 |
| `cmd/worker/main.go` | worker 依赖装配 | 是 |
| `pkg/api/graph/service.go` | graph insight snapshot 构建与缓存 | 是 |
| `internal/config/config.go` | 图谱洞察配置 | 是 |
| `pkg/metrics/metrics.go` | 预构建观测指标 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
worker job success
  -> queue.MarkSuccess
  -> job 完成
  -> 用户之后打开 /graph
  -> server 发现没有 snapshot
  -> 现算 insights
  -> 写入 graph_insight_snapshots
```

### 2.2 关键调用说明

- 当前 snapshot 构建只发生在 server 请求路径和 server 预热循环里。
- worker 在图库写入成功后不会主动触发洞察构建。

## 3. 当前实现机制

### 3.1 功能行为

- `GetProjectInsights` 会优先查内存缓存和数据库 snapshot。
- 都没有时，server 才会调用 Neo4j 实时构建。

### 3.2 关键逻辑

- `buildProjectVersion` 以“最新成功任务完成时间”作为洞察版本键。
- `snapshotGroup` 可以避免同一个 server 进程里重复构建。

### 3.3 已有保护/约束

- 有 snapshot 持久化
- 有 server 侧定时预热
- 有构建耗时指标

## 4. 已知问题

- 用户首次打开图谱页，仍可能成为某项目该版本的第一次真实构建触发者。
- server 预热是轮询型的，不一定刚好覆盖新完成的项目版本。
- worker 完成任务后没有直接利用“图库刚写完”的时间点。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- worker 成功收尾逻辑
- graph insight snapshot 构建逻辑

### 5.2 相关接口

- `GET /api/v1/projects/:id/graph/insights`

### 5.3 相关配置

- `GRAPH_INSIGHTS_PREWARM_*`
- `GRAPH_INSIGHTS_CACHE_TTL`

### 5.4 相关表结构 / 存储结构

- `graph_insight_snapshots`
- `jobs.completed_at`

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j 图写入已完成
- Job 已成功落库

### 6.2 下游影响

- 图谱页洞察接口更容易直接命中 snapshot
- worker 会多一条后台预构建分支

## 7. 现状结论

- 当前方案是否满足需求: 部分满足
- 主要缺口: 新版本洞察仍依赖用户首开请求触发
- 后续设计重点: 把构建前移到成功后后台链路，并控制并发和超时
