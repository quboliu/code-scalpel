# 需求分析

## 背景

GraphBrowse 相关 DTO ownership 已收口到 `pkg/graph/query`。继续检查 readmodel seam 时发现 `InsightReader` 仍直接暴露 `pkg/graph/neo4j` 的 `GraphInsights`、`InsightSelector` 与 `InsightDrilldown`。这让 API handler、service、memstore fake 和测试夹具继续依赖存储 adapter 的 DTO。

## 目标

- 将 `InsightReader` 的 project insights、drilldown selector 与 drilldown 结果改为 query-owned DTO。
- 将 Neo4j insight DTO 到 query DTO 的映射集中在 `pkg/graph/query/neo4jstore` adapter 内。
- 让 API graph insight 读路径与 memstore fake 不再因 InsightReader 依赖 Neo4j DTO。
- 保持 HTTP `GraphInsightsResponse` 与 `GraphInsightDrilldownResponse` schema 不变。

## 非目标

- 不修改 Neo4j insight Cypher 查询和 ranking 逻辑。
- 不修改 graph statistics；它已经使用 query-owned `GraphStats`。
- 不处理 CodeDisplay DTO ownership；CodeDisplay 涉及 projection、budget 与 Cards code graph builder，作为后续独立切片处理。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 graph readmodel 的开发者，我希望 InsightReader 的 interface 只暴露 query seam 自有类型，使 API 层和测试不需要认识 Neo4j DTO，Insight 数据结构变化可集中在 adapter 内处理。

## 输入输出

- 输入：`projectID`、`limit`；drilldown 另有 `InsightSelector`。
- 输出：query-owned `GraphInsights` 与 `InsightDrilldown`。
- 外部 HTTP 输出保持现有 JSON schema 不变。

## 影响范围

- `pkg/graph/query/insight.go`：新增 query-owned insight DTO，修改 `InsightReader` interface。
- `pkg/graph/query/neo4jstore/insight_adapter.go`：Neo4j DTO 映射到 query DTO。
- `pkg/graph/query/memstore/insight_fake.go` 与测试：切换为 query DTO。
- `pkg/api/graph/handler.go`：drilldown selector 切换为 query DTO。
- `pkg/api/graph/service.go`：Insight 映射函数入参从 Neo4j DTO 改为 query DTO。
- `pkg/api/graph/insights_readmodel_test.go`：测试夹具切换为 query DTO。

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 不改变 HTTP route、query string 参数或 JSON 字段。
- 映射测试必须覆盖 summary、hotspot、call pair、cycle、drilldown link 和 selector 字段。
- 提交 message 必须包含一致的 `task:`。

## 风险

- insight DTO 字段较多，漏映射会导致热点列表、跨包调用、循环依赖或 drilldown 信息丢失。
- handler selector 从 Neo4j DTO 改为 query DTO 后，cache key 和 adapter selector 转换必须保持字段一致。

## 验收标准

- `InsightReader.ProjectInsights` 返回 `*query.GraphInsights`。
- `InsightReader.InsightDrilldown` 使用 `query.InsightSelector` 并返回 `*query.InsightDrilldown`。
- API insight handler/service/readmodel 测试不再因 InsightReader import Neo4j DTO。
- `neo4jstore` adapter 有 insight 字段保持测试。
- 目标测试、宽范围 API/agent 测试、server 构建与 diff 检查通过。
