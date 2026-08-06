# 现状分析

## 当前实现位置

- `pkg/api/graph/service.go`
  - import `github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j`
  - `GetCatalogEntities` 中调用 `neo4j.IsValidEntityType(entityType)`。
- `pkg/graph/neo4j/client.go`
  - 定义 `validEntityTypes` map。
  - 导出 `IsValidEntityType`。
  - `Client.GetCatalogEntities` 用这个函数阻止非法 label 进入 `fmt.Sprintf` 拼接出来的 Cypher label。
- `pkg/graph/query/catalog.go`
  - 定义 Catalog readmodel seam 和 DTO，但没有 label vocabulary。

## 关键路径

1. HTTP handler 进入 `pkg/api/graph.Service.GetCatalogEntities`。
2. Service 先验证项目访问权限。
3. Service 通过 `neo4j.IsValidEntityType` 校验 entity type。
4. Service 调用注入的 `query.CatalogReader`。
5. Neo4j adapter 最终调用 `neo4j.Client.GetCatalogEntities`。
6. Neo4j client 再次校验 entity type 后拼接 label 并执行 Cypher。

## 已知问题

- API graph Module 对 Neo4j adapter 有不必要的直接依赖，削弱了前面 readmodel seam 收口的成果。
- `IsValidEntityType` 的名字和位置让领域词汇看起来像 Neo4j 私有工具，而不是 graph canonical vocabulary。
- 同一个 allow-list 既要服务 API fail-fast，也要服务 Neo4j label 拼接安全，但目前只能通过依赖 Neo4j 包复用。

## 上下游影响

- 上游：HTTP handler 和 API service 的错误行为需要保持不变。
- 下游：`query.CatalogReader` adapter 不需要改 interface。
- Neo4j：仍需要在拼接 Cypher label 前保留 fail-closed 校验。
- 测试：现有 `catalog_readmodel_test.go` 覆盖合法路径，但没有直接覆盖非法 entity type。

## 结论

这是一个小而明确的 locality 问题：Catalog entity label allow-list 属于 graph vocabulary，而不是 Neo4j adapter。抽到中立 Module 后，API 与 Neo4j adapter 都能通过同一 interface 复用这份知识，且不扩大 readmodel seam。
