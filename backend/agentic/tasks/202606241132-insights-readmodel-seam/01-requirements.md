# 需求分析：Insights readmodel seam 收口

## 背景

Graph read-model 主线已收口 legacy browse、FileGraph、Catalog、Knowledge facts、Map GeoJSON 等路径。当前 Graph insights 仍有两处直接调用 Neo4j client：

- `GetInsightDrilldown` 直接调用 `s.neo4jClient.GetInsightDrilldown`
- `buildInsightsSnapshot` fallback 直接调用 `s.neo4jClient.GetProjectInsights`

仓库已存在 `query.InsightReader`，但它只覆盖 `GraphStatistics`，没有覆盖 HTTP service 的 project insights snapshot fallback 和 drilldown 读取。继续保留直连会让 insight 的读取实现散落在 service 中。

## 目标

- 扩展已有 `query.InsightReader`，新增 project insights 和 drilldown 读取能力。
- 扩展生产 `neo4jstore.InsightAdapter`，委托现有 Neo4j reader。
- 扩展 `memstore.InsightFake`，支持 project insights 和 drilldown。
- 让 `GetInsightDrilldown` 和 `buildInsightsSnapshot` 不再直接调用 `s.neo4jClient`。
- 让 insight prewarm 可用性判断从 `neo4jClient != nil` 改为 `insightReader != nil`。
- 保持 HTTP contract、cache key、snapshot persistence、metrics 和 DTO mapping 不变。

## 非目标

- 不重写 insight Cypher 查询。
- 不改变 insight snapshot schema / persistence。
- 不迁移 QA schema fallback / QA graph enrichment。
- 不迁移 `neo4j.GraphInsights` / `InsightDrilldown` DTO 归属。
- 不改变 handler 参数。

## 用户故事

- 作为维护者，我希望 insights 的读取实现集中在 readmodel Adapter，让 Graph service 只保留权限、缓存、snapshot、metrics 和 API DTO 映射。
- 作为测试维护者，我希望可以用 fake InsightReader 覆盖 snapshot fallback 和 drilldown service path，不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetProjectInsights(ctx, projectID, limit)` 与 `GetInsightDrilldown(ctx, projectID, selector, limit)`。
- 输出：扩展后的 `query.InsightReader` Interface、Neo4j Adapter、memstore fake、Graph service 调用。

## 影响范围

- `pkg/graph/query/insight.go`
- `pkg/graph/query/neo4jstore/insight_adapter.go`
- `pkg/graph/query/memstore/insight_fake.go`
- `pkg/api/graph/service.go`
- 相关测试

## 约束

- `GraphStatistics` 现有调用方不能回归。
- Project insights fallback limit 仍为 5。
- Drilldown limit 仍为 12。
- Snapshot cache key 和 persistence 逻辑不迁出本切片。
- reader nil 时返回 `ErrGraphReadModelNotConfigured`。

## 风险

- 扩展已有 `InsightReader` 会影响所有实现该 Interface 的 fake/adapter。
- `buildInsightsSnapshot` 通过 singleflight 执行，测试要避开 cache/snapshot 干扰。
- Prewarm 可用性从 Neo4j client 改为 insight reader 后，需要确认 production router 已注入 readmodel。

## 验收标准

- `pkg/api/graph/service.go` 不再调用：
  - `s.neo4jClient.GetProjectInsights`
  - `s.neo4jClient.GetInsightDrilldown`
- `StartBackgroundTasks` 的 insight prewarm 可用性判断使用 `insightReader`。
- `GetProjectInsights` 可通过 fake InsightReader 构建 snapshot fallback。
- `GetInsightDrilldown` 可通过 fake InsightReader 返回 drilldown response。
- 相关 Go 测试、server build、cmd build 通过。
