# 交付总结：Graph browse readmodel seam 收口

本切片已完成 legacy graph browse 四个读取路径的 readmodel 收口。`GetProjectGraph`、`GetLayoutCommunities`、`GetPackageGraph`、`GetPackageStructure` 不再直接调用 `s.neo4jClient`，而是通过 `query.GraphBrowseReader` 读取；生产路径由 `neo4jstore.GraphBrowseAdapter` 委托 Neo4j client，测试路径由 `memstore.GraphBrowseFake` 提供 project/layout/package scoped 数据。

## 已完成项

- 新增 `query.GraphBrowseReader`。
- 新增 `neo4jstore.GraphBrowseAdapter`。
- 新增 `memstore.GraphBrowseFake` 与 fake 单测。
- `readmodel.NewNeo4j` 装配 `GraphBrowseReader`。
- `Service.WithReadModel` 注入 `browseReader`。
- 四个 legacy browse service 方法改为通过 `browseReader` 读取。
- 补充 service path 测试，覆盖 project graph、layout communities、package graph、package structure。

## 验证结论

- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `go build ./cmd/...` 通过。
- `git diff --check` 通过。

## 未完成项

- 未迁移 `neo4j` browse DTO 归属。
- 未迁移 `GetProjectInsights` / insight drilldown。
- 未迁移 QA schema fallback / QA graph enrichment。

## 闭环结论

本切片已按设计闭环。legacy graph browse 的读取 Interface 更深，Graph service 对 Neo4j client 的直接认知减少，测试可通过 fake reader 覆盖四个 service path；后续应继续处理 insights 或 QA 相关直连点。
