# 方案设计

## 候选方案

### 方案 A：保留 Neo4j DTO 透传

继续让 `PackageStructure` 返回 `neo4jclient.PackageStructureData`。

- 优点：无代码改动。
- 缺点：GraphBrowseReader 的 interface 仍泄漏存储实现，前几轮 DTO ownership 收口不完整。

### 方案 B：新增 query-owned PackageStructure DTO，并由 Neo4j adapter 映射

在 `pkg/graph/query` 定义 `PackageStructureData`、`PackageEntityNodeData`、`PackageInternalEdgeData`。`GraphBrowseReader.PackageStructure` 返回 query DTO。Neo4j adapter 调用 storage client 后映射为 query DTO。

- 优点：GraphBrowse seam 统一使用 query-owned DTO；存储 DTO 集中在 adapter 内；测试可直接跨 query seam 构造数据。
- 缺点：新增一层同形映射，需要测试覆盖字段保持。

## 最终方案

采用方案 B。该方案让 GraphBrowseReader 的所有 readmodel 返回类型都归属 query seam，Neo4j 类型只留在 `neo4jstore` adapter 内。

## 实施切片

1. 在 `pkg/graph/query/graph_browse.go` 新增 PackageStructure query DTO，并修改 interface 返回类型。
2. 修改 `pkg/graph/query/neo4jstore/graph_browse_adapter.go`，让 PackageStructure 通过映射函数返回 query DTO。
3. 新增 `package_structure_adapter.go` 和字段保持测试。
4. 修改 memstore fake 与测试夹具，使用 query DTO。
5. 静态搜索确认 API/query 层不再直接使用 PackageStructure Neo4j DTO。
6. 运行目标测试和构建。

## 变更点

- `pkg/graph/query/graph_browse.go`
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
- `pkg/graph/query/neo4jstore/package_structure_adapter.go`
- `pkg/graph/query/neo4jstore/package_structure_adapter_test.go`
- `pkg/graph/query/memstore/graph_browse_fake.go`
- `pkg/graph/query/memstore/graph_browse_fake_test.go`
- `pkg/api/graph/graph_browse_readmodel_test.go`

## 接口和数据结构

- `GraphBrowseReader.PackageStructure` 从 `*neo4jclient.PackageStructureData` 改为 `*query.PackageStructureData`。
- Query DTO 字段与 service 当前需要字段一致：
  - `PackageName`
  - `Entities`: `ID`、`Name`、`Type`、`MethodCount`、`InCalls`、`OutCalls`
  - `Edges`: `Source`、`Target`、`Type`、`Count`
- HTTP `PackageStructureResponse` 不变。

## 兼容性

这是内部 Go interface 变更，不改变 HTTP route、JSON schema、数据库结构或部署配置。

## 回滚方案

回滚本 commit 即可恢复 PackageStructure 透传 Neo4j DTO。没有数据库和外部协议变更，回滚风险低。

## 验证方案

- 静态搜索确认 PackageStructure 的 Neo4j DTO 只留在 `pkg/graph/query/neo4jstore` adapter 与 adapter 测试内。
- 运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`。
- 运行 `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
- 运行 `go build ./cmd/server`。
- 运行 `git diff --check`。
