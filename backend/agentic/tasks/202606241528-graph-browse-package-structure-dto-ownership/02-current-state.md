# 现状分析

## 当前实现位置

- `pkg/graph/query/graph_browse.go` 定义 `GraphBrowseReader`，其中 `PackageStructure` 返回 `*neo4jclient.PackageStructureData`。
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go` 的 `PackageStructure` 直接透传 `a.client.GetPackageStructure`。
- `pkg/graph/query/memstore/graph_browse_fake.go` 的 `PackageStructures` 使用 `map[string]*neo4jclient.PackageStructureData`。
- `pkg/api/graph/service.go` 的 `GetPackageStructure` 将读取数据映射为 HTTP DTO。
- `pkg/api/graph/graph_browse_readmodel_test.go` 和 `pkg/graph/query/memstore/graph_browse_fake_test.go` 仍用 Neo4j DTO 构造 PackageStructure fixture。

## 关键路径

1. Handler 解析 `GET /projects/:id/graph/packages/:packageName/structure`。
2. Service 完成项目访问校验。
3. Service 调用 `browseReader.PackageStructure(ctx, projectID, packageName)`。
4. Neo4j adapter 调用 `Client.GetPackageStructure`。
5. Service 将包名、实体与内部边映射成 `PackageStructureResponse`。

## 已知问题

- GraphBrowseReader 的最后一个方法仍泄漏 Neo4j DTO，query seam 的 interface 不完整。
- memstore fake 作为 query adapter 却要构造 Neo4j package structure DTO，降低测试 locality。
- API 测试夹具需要知道 `neo4jclient.PackageEntityNodeData` 与 `neo4jclient.PackageInternalEdgeData`。

## 上下游影响

- 上游 Neo4j 查询实现可保持不变。
- 下游 HTTP response schema 可保持不变。
- 完成后 GraphBrowseReader 的所有浏览类返回 DTO 都归属 query seam。
