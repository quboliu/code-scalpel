# 需求分析：Catalog readmodel seam 收口

## 背景

Graph read-model 主线已完成 QA search、graph tools、Raw/CFG、Code Display、Map GeoJSON、Knowledge facts 等读取路径收口。当前 `pkg/api/graph/service.go` 的 Catalog 入口仍直接依赖 `s.neo4jClient`：

- `GetCatalogSummary`
- `GetCatalogEntities`
- `GetEntityRelations`

这些接口组成同一个图谱实体目录读取面，负责按实体类型统计、分页列出实体，以及展示实体一跳关系。继续放在 Graph HTTP service 内，会让 service 同时承担权限、缓存、参数规整、Neo4j reader 选择与 DTO 映射，Interface 不够深。

## 目标

- 新增 `query.CatalogReader` seam，表达 Graph Catalog 所需的三个实体目录读取能力。
- 新增生产 `neo4jstore.CatalogAdapter`，封装现有 Neo4j catalog reader。
- 新增 `memstore.CatalogFake`，用于 service/readmodel 测试。
- 让 `pkg/graph/readmodel.Model` 暴露 `CatalogReader()`。
- 让 `GetCatalogSummary` / `GetCatalogEntities` / `GetEntityRelations` 不再直接调用 `s.neo4jClient`。
- 保持 HTTP contract、分页规整、entity type allow-list、cache key 与 DTO 映射不变。

## 非目标

- 不迁移 `GetFileGraph`，它是文件局部子图，不混入 Catalog seam。
- 不迁移 `GetGraphSchema` / QA enrichment，它们牵涉 LLM fallback 与 QA 结果增强。
- 不迁移 legacy `GetProjectGraph` / package graph / layout communities。
- 不改变 Neo4j catalog Cypher 查询。
- 不迁移 `neo4j` DTO 归属。

## 用户故事

- 作为维护者，我希望实体目录的三类读取统一走 readmodel seam，让 Graph service 只负责 HTTP service policy 和 API DTO 映射。
- 作为测试维护者，我希望可以用 fake CatalogReader 验证 catalog service path，不依赖真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetCatalogSummary`、`GetCatalogEntities`、`GetEntityRelations`。
- 输出：`query.CatalogReader` Interface、Neo4j production Adapter、memstore fake、readmodel/service 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/service.go`
- `pkg/api/graph/service_readmodel_test.go`
- 新增 catalog service path 测试

## 约束

- API 层继续负责 `neo4j.IsValidEntityType` allow-list 判断，避免非法 label 进入 reader。
- API 层继续负责 page/pageSize 规整，保持外部行为不变。
- summary 和 entity relations 的缓存逻辑不迁出本切片。
- reader nil 时返回 `ErrGraphReadModelNotConfigured`，不再通过 nil `neo4jClient` 暗含不可用。

## 风险

- `ReadModel` Interface 扩展会影响测试 fake。
- `CatalogReader` 暂时返回 `neo4j` DTO，这是分步迁移的债务。
- `GetCatalogEntities` 返回三值，fake 和 adapter 必须保持 total 语义。

## 验收标准

- `pkg/api/graph/service.go` 的 Catalog 三个方法不再直接调用：
  - `s.neo4jClient.GetCatalogSummary`
  - `s.neo4jClient.GetCatalogEntities`
  - `s.neo4jClient.GetEntityRelations`
- `pkg/graph/readmodel.NewNeo4j` 暴露 `CatalogReader`。
- `GetCatalogSummary` / `GetCatalogEntities` / `GetEntityRelations` 可通过 fake CatalogReader 验证 service path。
- 相关 Go 测试、server build、cmd build 通过。
