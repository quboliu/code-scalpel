# 现状分析

## 当前实现位置

- `pkg/graph/query/graph_browse.go` 定义 `GraphBrowseReader`，其中 `PackageGraph` 返回 `*neo4jclient.PackageGraphData`。
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go` 的 `PackageGraph` 直接透传 `a.client.GetPackageGraph`。
- `pkg/graph/query/memstore/graph_browse_fake.go` 的 `PackageGraphs` fixture 使用 `map[string]*neo4jclient.PackageGraphData`。
- `pkg/api/graph/service.go` 的 `GetPackageGraph` 将读取数据映射为 HTTP DTO。
- `pkg/api/graph/graph_browse_readmodel_test.go` 通过 memstore fake 构造 package graph 数据，目前测试夹具仍使用 Neo4j DTO。

## 关键路径

1. Handler 解析 `GET /projects/:id/graph/packages`。
2. Service 完成项目访问校验。
3. Service 调用 `browseReader.PackageGraph(ctx, projectID)`。
4. Neo4j adapter 调用 `Client.GetPackageGraph`。
5. Service 将 package graph 数据映射成 `PackageGraphResponse`。

## 已知问题

- query seam 的 interface 泄漏存储 adapter DTO，调用者需要知道 `pkg/graph/neo4j` 类型。
- memstore fake 作为 query adapter 却必须构造 Neo4j DTO，测试 seam 与生产 adapter seam 混在一起。
- PackageGraph 与 ProjectGraph/LayoutCommunities 的 ownership 不一致，维护者需要额外记忆哪类 DTO 属于 Neo4j。

## 上下游影响

- 上游 Neo4j 查询实现可保持不变。
- 下游 API response schema 可保持不变。
- 测试夹具会从 Neo4j DTO 切换到 query DTO。
- PackageStructure 仍保留遗留形态，作为下一轮独立切片处理。
