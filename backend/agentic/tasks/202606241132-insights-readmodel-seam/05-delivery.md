# 交付总结：Insights readmodel seam 收口

## 任务目标

将 Graph insights 的 project insights fallback 与 insight drilldown 读取从 `pkg/api/graph/service.go` 的 Neo4j 直连迁移到 readmodel seam，继续降低 Graph API service 对 Neo4j client 的直接依赖。

## 实施内容

- 扩展 `query.InsightReader`，新增 `ProjectInsights` 与 `InsightDrilldown`。
- 扩展 `neo4jstore.InsightAdapter`，委托既有 Neo4j client 方法。
- 扩展 `memstore.InsightFake`，支持 stats、project insights、drilldown、错误注入与 limit 记录。
- 为 Graph service 增加 `insightReader` 字段，并通过 `ReadModel.InsightReader()` 注入。
- 将 `GetInsightDrilldown` 改为调用 `insightReader.InsightDrilldown`。
- 将 `buildInsightsSnapshot` 的 fallback 构建改为调用 `insightReader.ProjectInsights`。
- 将 insight prewarm 可用性判断从 `neo4jClient` 改为 `insightReader`。
- 新增 fake 单测和 Graph service path 测试，覆盖 fallback build 与 drilldown。

## 关键决策

采用扩展既有 `query.InsightReader` 的方案，而不是新增平行 reader。原因是 graph statistics、project insights 与 drilldown 都属于 insight 读取能力，集中在同一个 seam 更利于后续把 Graph API 的 Neo4j 依赖继续收口。

本切片暂时保留 `query.InsightReader` 对 Neo4j DTO 的引用，没有在本次拆出独立 query DTO；这是为了控制改动范围，避免同时触碰 HTTP mapping、Neo4j DTO ownership 与前端 contract。

## 验证结果

已执行并通过：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`

静态搜索确认 `pkg/api/graph/service.go` 不再调用 `s.neo4jClient.GetProjectInsights` 或 `s.neo4jClient.GetInsightDrilldown`。

## 未完成项

Graph API 中仍有少量既有 Neo4j 直连：

- `unified_qa.go` 的 `GetSubgraphByEntityIDs`
- `service.go` 的 `GetGraphSchema`
- `service.go` 的 `GetSubgraphByNames`

这些属于下一批 schema / QA enrichment / subgraph seam 收口，不在本切片内处理。

## 闭环结论

本任务已闭环。Insights fallback 与 drilldown 已收口到 readmodel seam，Graph service 的直接 Neo4j 依赖继续减少，测试和构建验证通过。
