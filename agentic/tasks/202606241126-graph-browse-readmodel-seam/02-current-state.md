# 现状分析：Graph browse readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/service.go`
  - `GetProjectGraph`：权限、version、cache、metrics、直接调用 `s.neo4jClient.GetProjectGraph`、DTO 映射。
  - `GetLayoutCommunities`：权限、graph version、直接调用 `s.neo4jClient.GetLayoutCommunities`、DTO 映射。
  - `GetPackageGraph`：权限、直接调用 `s.neo4jClient.GetPackageGraph`、DTO 映射。
  - `GetPackageStructure`：权限、直接调用 `s.neo4jClient.GetPackageStructure`、DTO 映射。
- `pkg/graph/neo4j/client.go`
  - 定义 `GraphData`、`PackageGraphData`、`PackageStructureData` 和相关 DTO。
- `pkg/graph/neo4j/layout.go`
  - 定义 `LayoutCommunitiesData` 和 `GetLayoutCommunities`。
- `pkg/graph/readmodel/model.go`
  - 已有 Search、Insights、Traversal、Raw、CFG、Code、MapGeo、Knowledge、Catalog、FileGraph readers。
  - 尚无 GraphBrowse reader。

## 关键路径

Project graph：

1. 校验用户可访问 project。
2. `buildProjectVersion` 生成 cache version。
3. 查 graph cache，记录 hit/miss metrics。
4. 直接读 Neo4j project graph。
5. 映射成 `GraphResponse` 并缓存。

Layout communities：

1. 校验用户可访问 project。
2. `buildProjectVersion` 生成 graph version。
3. 直接读 Neo4j layout communities。
4. 映射成 `LayoutCommunitiesResponse`。

Package graph：

1. 校验用户可访问 project。
2. 直接读 Neo4j package graph。
3. 映射成 `PackageGraphResponse`。

Package structure：

1. 校验用户可访问 project。
2. 直接读 Neo4j package structure。
3. 映射成 `PackageStructureResponse`。

## 已知问题

- Graph service 仍知道 legacy browse 的 Neo4j 实现。
- service path 缺少 fake reader 测试。
- Project graph、layout communities、package graph、package structure 的 DTO 都仍来自 Neo4j 层，后续 DTO 迁移面较大。

## 影响上下游

- 上游：`readmodel.NewNeo4j` production wiring。
- 中游：Graph HTTP service 的四个 legacy browse 方法。
- 下游：handler 与前端 legacy graph / layout community / package graph 响应。
- 外部 contract：HTTP route、query 参数、JSON response 不应变化。

## 当前可用测试

- `layout_response_test.go` 覆盖 `LayoutCommunitiesResponse` JSON shape。
- 可复用 `newLayoutRebuildTestDB` / `insertLayoutRebuildProject` 搭建权限上下文。
- readmodel wiring 测试已覆盖其它 readers，可扩展覆盖 GraphBrowseReader。
