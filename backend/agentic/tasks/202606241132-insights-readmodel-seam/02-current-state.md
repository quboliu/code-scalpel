# 现状分析：Insights readmodel seam 收口

## 当前实现位置

- `pkg/graph/query/insight.go`
  - 已定义 `InsightReader`，目前只包含 `GraphStatistics`。
- `pkg/graph/query/neo4jstore/insight_adapter.go`
  - 实现 `GraphStatistics` 的 Neo4j Cypher。
- `pkg/api/graph/service.go`
  - `GetProjectInsights` 先读最新 code analysis version，再走 `getProjectInsightsSnapshot`。
  - `buildInsightsSnapshot` 缓存未命中且 DB snapshot 未命中时，直接调用 `s.neo4jClient.GetProjectInsights`。
  - `GetInsightDrilldown` 校验权限、version、cache 后，直接调用 `s.neo4jClient.GetInsightDrilldown`。
  - `StartBackgroundTasks` 用 `s.neo4jClient == nil` 判断 prewarm 是否可运行。
- `pkg/graph/neo4j/client.go`
  - 定义 `GraphInsights`、`GraphInsightsSummary`、`HotspotItem`、`CallPairItem`、`CycleItem`、`InsightSelector`、`InsightDrilldown`、`DrilldownLink`。

## 关键路径

Project insights：

1. 校验用户可访问 project。
2. 读取最新 code_analysis version。
3. 查内存 cache。
4. 查 DB snapshot。
5. 未命中时 singleflight build。
6. 直接调用 Neo4j `GetProjectInsights`。
7. 映射成 API `GraphInsightsResponse`，持久化 snapshot，写入内存 cache，记录 metrics。

Insight drilldown：

1. 校验用户可访问 project。
2. 读取最新 code_analysis version。
3. 构造 drilldown cache key。
4. 查内存 cache。
5. 直接调用 Neo4j `GetInsightDrilldown`。
6. 映射成 API `GraphInsightDrilldownResponse` 并缓存。

## 已知问题

- insights 读取有一半在 `query.InsightReader`，一半仍在 `Service` 直连 Neo4j，seam 不完整。
- service path 没有用 fake reader 覆盖 project insights fallback 和 drilldown。
- prewarm 仍通过 `neo4jClient` 判断可用性，而真正依赖的是 insights 读取能力。

## 影响上下游

- 上游：`readmodel.NewNeo4j` 已装配 `InsightReader`。
- 中游：`GetProjectInsights`、`PrebuildProjectInsights`、background prewarm、`GetInsightDrilldown`。
- 下游：handler 与前端 insight dashboard/drilldown response。
- 外部 contract：HTTP route、query 参数、JSON response 不应变化。

## 当前可用测试

- `knowledge_graph_test.go` 已覆盖 `GetProjectInsights` 使用最新 code_analysis snapshot，不触发 Neo4j fallback。
- 尚缺：fake InsightReader fallback 构建 snapshot 的测试。
- 尚缺：fake InsightReader drilldown service path 测试。
