# 验证说明

## 静态检查

- `rg -n "neo4jclient\\.(GraphInsights|GraphInsightsSummary|HotspotItem|CallPairItem|CycleItem|InsightSelector|InsightDrilldown|DrilldownLink)|neo4j\\.InsightSelector|neo4j\\.(HotspotItem|CallPairItem|CycleItem|DrilldownLink)" pkg/graph/query pkg/api/graph --glob '*.go'`
  - 结果：Insight 相关 Neo4j DTO 只保留在 `pkg/graph/query/neo4jstore` adapter 映射和映射测试内。
- `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/insight.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/insights_readmodel_test.go pkg/api/graph/handler.go --glob '*.go'`
  - 结果：无匹配，Insight interface、fake、API insight 测试与 handler 已不依赖 Neo4j DTO。
- `git diff --check`
  - 结果：通过，无 whitespace error。

## 自动化测试

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
  - 结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 未执行项

- 未执行前端冒烟；本轮是内部 Go readmodel seam 和测试夹具改动，不改变 HTTP schema 或前端交互。
- 未执行 Neo4j 集成栈；本轮没有改 Neo4j 查询，只新增 adapter 字段映射，并用 adapter 单测覆盖字段保持。

## 后续观察

静态搜索显示 CodeDisplayReader 仍使用 `neo4jclient.CodeDisplayBudget` 与 `neo4jclient.CodeDisplayProjection`，API code graph builder 和测试也仍依赖 Neo4j projection。建议下一轮单独处理 CodeDisplay projection/budget ownership。
