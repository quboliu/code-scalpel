# 现状分析：CatalogReader 仍泄漏 Neo4j DTO

## 当前实现位置

- `pkg/graph/query/catalog.go` 定义 `CatalogReader`，返回：
  - `neo4j.CatalogTypeCount`
  - `neo4j.CatalogEntity`
  - `neo4j.CatalogEntityDetail`
  - `neo4j.EntityRelation`
- `pkg/graph/query/neo4jstore/catalog_adapter.go` 直接返回 `neo4j.Client` 查询结果，没有映射层。
- `pkg/graph/query/memstore/catalog_fake.go` 和测试直接使用 Neo4j DTO。
- `pkg/api/graph/catalog_readmodel_test.go` 使用 Neo4j DTO 构造 fake 返回值。

## 关键路径

1. `Service.GetCatalogSummary`
2. `Service.GetCatalogEntities`
3. `Service.GetEntityRelations`
4. `query.CatalogReader`
5. `neo4jstore.CatalogAdapter` 或 `memstore.CatalogFake`
6. `neo4j.Client.GetCatalogSummary` / `GetCatalogEntities` / `GetEntityRelations`

## 已知问题

- `CatalogReader` 的 Interface 需要调用方知道 Neo4j DTO，Interface 比实际用途更泄漏 implementation。
- `memstore` fake 本应是 query seam 的测试 adapter，却继续 import storage 包。
- `Service` 已经把 reader DTO 转成 Graph HTTP DTO，因此 query DTO 迁移不会要求 HTTP DTO 改动。

## 影响上下游

- 上游：Graph HTTP service 继续依赖 `query.CatalogReader`。
- 下游：Neo4j adapter 需要承担 DTO 映射。
- 外部：HTTP JSON schema 不变。

## 搜索证据

`rg -n "neo4jclient\\.|neo4j\\." pkg/graph/query/*.go pkg/graph/query/memstore/*.go pkg/api/graph/*readmodel_test.go --glob '*.go'` 显示 Catalog seam 的 Neo4j DTO 泄漏点集中在：

- `pkg/graph/query/catalog.go`
- `pkg/graph/query/memstore/catalog_fake.go`
- `pkg/graph/query/memstore/catalog_fake_test.go`
- `pkg/api/graph/catalog_readmodel_test.go`
- `pkg/graph/query/neo4jstore/catalog_adapter.go`

其中 `neo4jstore` adapter 是合理保留点，其余应迁移到 query DTO。
