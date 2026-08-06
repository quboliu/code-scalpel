# 05 修改说明

## 文档信息

- Task ID: `202603100658-graph-insights-cold-start-optimization`
- 需求标题: 图谱洞察冷请求多级性能优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改了什么

- 给图谱洞察增加了持久化 snapshot
- 给 `server` 增加了洞察后台预热
- 把热点函数和核心入口函数改成共享一份函数统计
- 增加了洞察构建和快照命中指标

## 2. 为什么这么改

- 只靠进程内缓存无法解决真正的冷请求
- 只优化单条 Cypher 无法解决重启后的重复重算
- 因此本次同时覆盖三层:
  - 查询层
  - 服务层
  - 生命周期层

## 3. 改动文件

- 配置与模型:
  - `internal/config/config.go`
  - `internal/models/graph_insight_snapshot.go`
- 启动与路由:
  - `cmd/server/main.go`
  - `pkg/api/router.go`
- graph service:
  - `pkg/api/graph/service.go`
- neo4j 查询:
  - `pkg/graph/neo4j/client.go`
- metrics:
  - `pkg/metrics/metrics.go`

## 4. 配置变更

- 新增配置:
  - `GRAPH_INSIGHTS_CACHE_TTL`
  - `GRAPH_INSIGHTS_PREWARM_ENABLED`
  - `GRAPH_INSIGHTS_PREWARM_INTERVAL`
  - `GRAPH_INSIGHTS_PREWARM_PROJECTS`
  - `GRAPH_INSIGHTS_FUNCTION_TOP_LIMIT`

## 5. 数据变更

- 新增数据库表:
  - `graph_insight_snapshots`

## 6. 接口变更

- 无对外 API 协议变更

## 7. 已知限制

- 首次无 snapshot 的版本仍需要一次实时构建
- 当前大项目首次冷构建已降到约 `5.6s`，但不是最终极限
- 后续仍可继续做更激进的离线预计算
