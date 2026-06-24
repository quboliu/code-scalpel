# 现状分析：Catalog readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/service.go`
  - `GetCatalogSummary`：权限校验、build project version、cache、直接调用 `s.neo4jClient.GetCatalogSummary`、DTO 映射。
  - `GetCatalogEntities`：权限校验、entity type allow-list、分页规整、直接调用 `s.neo4jClient.GetCatalogEntities`、DTO 映射。
  - `GetEntityRelations`：权限校验、build project version、cache、直接调用 `s.neo4jClient.GetEntityRelations`、DTO 映射。
- `pkg/graph/neo4j/client.go`
  - 定义 `CatalogTypeCount`、`CatalogEntity`、`CatalogEntityDetail`、`EntityRelation` DTO。
  - 实现三个 Neo4j catalog reader。
- `pkg/graph/readmodel/model.go`
  - 已有 Search、Insights、Traversal、Raw、CFG、Code、MapGeo、Knowledge readers。
  - 尚无 Catalog reader。

## 关键路径

Catalog summary：

1. 校验用户可访问 project。
2. 通过 `buildProjectVersion` 构造 cache version。
3. 查 `catalogSummaryCache`。
4. 直接读 Neo4j summary counts。
5. 映射成 `CatalogSummaryResponse` 并缓存。

Catalog entities：

1. 校验用户可访问 project。
2. 校验 entity type allow-list。
3. 规整 page/pageSize。
4. 直接读 Neo4j paginated entities。
5. 映射成 `CatalogEntitiesResponse`。

Entity relations：

1. 校验用户可访问 project。
2. 通过 `buildProjectVersion` 构造 cache version。
3. 查 `entityRelCache`。
4. 直接读 Neo4j entity detail + relations。
5. 映射成 `EntityRelationsResponse` 并缓存。

## 已知问题

- Graph service 仍知道 catalog 的具体 Neo4j 实现。
- service path 没有针对 injected catalog reader 的测试。
- Catalog 三个方法和 Neo4j client 直接耦合，后续若 DTO 归属迁移会扩大影响范围。
- `service.go` 的 Graph read 方法仍混合多种职责，本切片先切出实体目录这一组。

## 影响上下游

- 上游：`readmodel.NewNeo4j` production wiring。
- 中游：Graph HTTP service 的 catalog 三个方法。
- 下游：handler 与前端 catalog/entity relations 响应。
- 外部 contract：HTTP route、query 参数、JSON response 不应变化。

## 当前可用测试

- 当前没有 catalog service path 专用测试。
- 可复用 `newLayoutRebuildTestDB` / `insertLayoutRebuildProject` 搭建权限上下文。
- readmodel wiring 测试已覆盖其它 readers，可扩展覆盖 CatalogReader。
