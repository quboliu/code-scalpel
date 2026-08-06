# 现状分析

## 当前实现位置

- `pkg/graph/query/insight.go` 定义 `InsightReader`，其中 `ProjectInsights` 返回 `*neo4jclient.GraphInsights`，`InsightDrilldown` 使用 `neo4jclient.InsightSelector` 并返回 `*neo4jclient.InsightDrilldown`。
- `pkg/graph/query/neo4jstore/insight_adapter.go` 直接透传 `GetProjectInsights` 与 `GetInsightDrilldown`。
- `pkg/graph/query/memstore/insight_fake.go` 的 fake fixture 使用 Neo4j insight DTO。
- `pkg/api/graph/handler.go` 在 drilldown handler 内构造 `neo4j.InsightSelector`。
- `pkg/api/graph/service.go` 的 insight 映射函数使用 `neo4j.HotspotItem`、`neo4j.CallPairItem`、`neo4j.CycleItem` 与 `neo4j.DrilldownLink`。
- `pkg/api/graph/insights_readmodel_test.go` 和 `pkg/graph/query/memstore/insight_fake_test.go` 使用 Neo4j DTO 构造 fixture。

## 关键路径

1. `GET /projects/:id/graph/insights` 触发 service 构建或读取 insights snapshot。
2. Service 调用 `insightReader.ProjectInsights(ctx, projectID, 5)`。
3. Neo4j adapter 调用 storage client，service 再映射为 `GraphInsightsResponse`。
4. `GET /projects/:id/graph/insights/drilldown` 由 handler 解析 selector。
5. Service 调用 `insightReader.InsightDrilldown(ctx, projectID, selector, 12)` 并映射为 `GraphInsightDrilldownResponse`。

## 已知问题

- InsightReader interface 泄漏存储 adapter DTO，seam 的 interface 仍浅。
- Handler 为了构造 selector 直接 import Neo4j 包，HTTP 层知道了 storage DTO。
- Service 映射函数的入参是 Neo4j DTO，后续 DTO 字段变更会扩散到 API 层。
- memstore fake 作为 query adapter 却必须构造 Neo4j DTO，测试 locality 不足。

## 上下游影响

- 上游 Neo4j 查询实现可保持不变。
- 下游 HTTP response schema 可保持不变。
- 完成后 InsightReader 和 GraphBrowseReader 都将使用 query-owned DTO。
- CodeDisplayReader 仍是后续较大切片。
