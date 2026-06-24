# 05 交付总结

本任务完成了 Agent 实体搜索 Graph tool 的 readmodel seam 收口。`search_entities` 不再直接依赖 `*neo4j.Client`，改为依赖 `query.EntitySearchReader`。生产路径通过 `neo4jstore.EntitySearchAdapter` 委托既有 Neo4j client，测试路径通过 `memstore.EntitySearchFake` 验证参数透传、返回值和未配置错误。

## 1. 交付内容

- 新增 `query.EntitySearchReader`。
- 新增 `neo4jstore.EntitySearchAdapter`，将 Neo4j `EntitySummary` 映射为 `query.EntitySummary`。
- 新增 `memstore.EntitySearchFake` 和 fake 行为测试。
- 扩展 `readmodel.Readers`、`Model.NewNeo4j()` 与 `Model.EntitySearchReader()`。
- 迁移 `SearchEntitiesTool` 到 entity search reader。
- 清理 `RegisterGraphTools` / `RegisterAll` 的 Neo4j client 参数，并更新 API runtime builder 与注册器测试。
- 扩展 QA panels，使其同时支持 `[]query.EntitySummary` 和 legacy `[]neo4jclient.EntitySummary`。

## 2. 验证结果

- `rg -n "neo4jclient|\*neo4jclient\\.Client|Client \*neo4j|Client: client" pkg/agent/tools --glob '*.go'`: 通过，退出码 1，无匹配。
- `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph`: 通过。
- `go test -count=1 ./pkg/agent/... ./pkg/api/...`: 通过。
- `go build ./cmd/server`: 通过。
- `git diff --check`: 通过。

## 3. 闭环结论

本切片已闭环。Agent graph tools 层已经不再直接依赖 Neo4j client，注册器也不再接收 Neo4j client 参数。下一步应从 legacy `query.AnalysisReader` 和相关 fake/adapter 中清理已经迁出的旧方法，继续缩小过宽 Interface。
