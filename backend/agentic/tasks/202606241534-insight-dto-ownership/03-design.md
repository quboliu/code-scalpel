# 方案设计

## 候选方案

### 方案 A：只替换 ProjectInsights/Drilldown 结果 DTO

新增 query-owned result DTO，但保留 `neo4jclient.InsightSelector`。

- 优点：改动更小。
- 缺点：handler/service 仍因 selector import Neo4j，InsightReader interface 没有完全收口。

### 方案 B：同时迁移 selector 与 result DTO

在 `pkg/graph/query` 定义 `GraphInsights`、`GraphInsightsSummary`、`HotspotItem`、`CallPairItem`、`CycleItem`、`InsightSelector`、`InsightDrilldown` 与 `DrilldownLink`。Neo4j adapter 负责在 query DTO 与 Neo4j DTO 之间映射。

- 优点：InsightReader interface 完整归属 query seam；API handler/service 和 memstore fake 不再因 insight readmodel 认识 Neo4j DTO；locality 最好。
- 缺点：字段较多，需要 adapter 测试覆盖完整映射。

## 最终方案

采用方案 B。selector 是 InsightReader interface 的输入一部分，也属于调用者必须知道的 interface；如果不迁移 selector，seam 仍然泄漏存储 DTO。

## 实施切片

1. 在 `pkg/graph/query/insight.go` 新增 insight query DTO，并修改 `InsightReader` interface。
2. 在 `pkg/graph/query/neo4jstore/insight_adapter.go` 增加 Neo4j DTO 到 query DTO 的映射，以及 query selector 到 Neo4j selector 的转换。
3. 新增 `insight_adapter_test.go` 覆盖 ProjectInsights、Drilldown 与 selector 字段保持。
4. 修改 memstore fake 与 fake 测试，使用 query DTO。
5. 修改 API handler/service 与 readmodel 测试，使用 query DTO。
6. 静态搜索确认 InsightReader 相关调用层不再使用 Neo4j insight DTO。
7. 运行目标测试和构建。

## 变更点

- `pkg/graph/query/insight.go`
- `pkg/graph/query/neo4jstore/insight_adapter.go`
- `pkg/graph/query/neo4jstore/insight_adapter_test.go`
- `pkg/graph/query/memstore/insight_fake.go`
- `pkg/graph/query/memstore/insight_fake_test.go`
- `pkg/api/graph/handler.go`
- `pkg/api/graph/service.go`
- `pkg/api/graph/insights_readmodel_test.go`

## 接口和数据结构

- `ProjectInsights(ctx, projectID, limit)` 返回 `*query.GraphInsights`。
- `InsightDrilldown(ctx, projectID, query.InsightSelector, limit)` 返回 `*query.InsightDrilldown`。
- Query DTO 字段保持与 Neo4j 结果当前提供字段同形。
- HTTP `GraphInsightsResponse` 与 `GraphInsightDrilldownResponse` 不变。

## 兼容性

这是内部 Go interface 变更，不改变 HTTP route、query string、JSON schema、数据库结构或部署配置。

## 回滚方案

回滚本 commit 即可恢复 InsightReader 透传 Neo4j DTO。没有数据库和外部协议变更，回滚风险低。

## 验证方案

- 静态搜索确认 API insight readmodel、memstore fake 和 query interface 不再依赖 Neo4j insight DTO。
- 运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`。
- 运行 `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
- 运行 `go build ./cmd/server`。
- 运行 `git diff --check`。
