# 交付总结：Catalog readmodel seam 收口

本切片已完成 Graph Catalog 三个实体目录读取路径的 readmodel 收口。`GetCatalogSummary`、`GetCatalogEntities`、`GetEntityRelations` 不再直接调用 `s.neo4jClient`，而是通过 `query.CatalogReader` 读取事实；生产路径由 `neo4jstore.CatalogAdapter` 委托 Neo4j client，测试路径由 `memstore.CatalogFake` 提供 project/page/entity scoped 数据。

## 已完成项

- 新增 `query.CatalogReader`。
- 新增 `neo4jstore.CatalogAdapter`。
- 新增 `memstore.CatalogFake` 与 fake 单测。
- `readmodel.NewNeo4j` 装配 `CatalogReader`。
- `Service.WithReadModel` 注入 `catalogReader`。
- `GetCatalogSummary` / `GetCatalogEntities` / `GetEntityRelations` 改为通过 `catalogReader` 读取。
- 补充 service path 测试，验证 injected CatalogReader 覆盖 summary、分页 entities 和 entity relations。

## 验证结论

- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `go build ./cmd/...` 通过。
- `git diff --check` 通过。

## 未完成项

- 未迁移 `GetFileGraph`。
- 未迁移 `GetGraphSchema` / QA enrichment。
- 未迁移 legacy project/package/layout graph 直连。
- 未迁移 `neo4j` catalog DTO 归属。

## 闭环结论

本切片已按设计闭环。Graph service 对 Catalog 读取的 Interface 更深，Neo4j 读取 Locality 集中到 Adapter，测试可通过 fake reader 覆盖 service path；后续应继续按功能群迁移 `GetFileGraph` 或 QA schema/enrichment 直连点。
