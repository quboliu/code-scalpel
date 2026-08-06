# 方案设计：Catalog reader seam

## 候选方案

### 方案 A：把 catalog 三个 Neo4j 方法原样挂进 Service helpers

做法：在 `Service` 上新增三个 helper，内部仍调用 `s.neo4jClient`。

优点：改动小。

缺点：没有真正的 seam；测试仍不能替换读取行为；Graph service 继续知道 Neo4j client。

### 方案 B：新增 role-shaped CatalogReader

做法：

```go
type CatalogReader interface {
    CatalogSummary(ctx, projectID) ([]neo4jclient.CatalogTypeCount, error)
    CatalogEntities(ctx, projectID, entityType string, page, pageSize int, search string) ([]neo4jclient.CatalogEntity, int, error)
    EntityRelations(ctx, projectID, elementID string, limit int) (*neo4jclient.CatalogEntityDetail, []neo4jclient.EntityRelation, error)
}
```

生产 `neo4jstore.CatalogAdapter` 委托 Neo4j client，测试使用 `memstore.CatalogFake`。

优点：Catalog 的读取能力集中到一个 Interface；生产与 fake 两个 Adapter 让 seam 真实存在；Graph service 只保留权限、缓存、分页规整与 API DTO 映射。

缺点：暂时仍使用 `neo4j` DTO，DTO 归属后续再清理。

## 最终方案

采用方案 B。

## 变更点

- `pkg/graph/query/catalog.go`
  - 新增 `CatalogReader`。
- `pkg/graph/query/neo4jstore/catalog_adapter.go`
  - 新增生产 Adapter。
- `pkg/graph/query/memstore/catalog_fake.go`
  - 新增 fake reader，支持按 project/entityType/search/page/pageSize/elementID 返回数据或 error。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `Catalog query.CatalogReader`。
  - `NewNeo4j` 装配 `neo4jstore.NewCatalogAdapter(client)`。
  - 新增 `CatalogReader()`。
- `pkg/api/graph/service.go`
  - `Service` 增加 `catalogReader`。
  - `ReadModel` Interface 增加 `CatalogReader()`。
  - `WithReadModel` 注入。
  - Catalog 三个方法改为使用 `catalogReader`。
- 测试
  - readmodel wiring 测试覆盖 CatalogReader。
  - memstore fake 测试覆盖 summary/entities/entity relations。
  - service path 测试覆盖 Catalog summary/entities/entity relations 使用 injected reader。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.CatalogReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`NewService` 签名不变；生产 `NewService` 仍通过 `readmodel.NewNeo4j(neo4jClient)` 装配 readers。未注入 reader 时，Catalog 三个 service 方法返回 `ErrGraphReadModelNotConfigured`。

## 回滚方案

回滚本提交即可恢复 Catalog 三个方法直接调用 `s.neo4jClient` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
