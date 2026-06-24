# 方案设计

## 候选方案

### 方案 A：继续透传 Neo4j DTO

不改接口，只在注释中说明遗留状态。

- 优点：无代码改动。
- 缺点：seam 仍浅，测试和 API 层继续依赖存储 DTO，locality 没有改善。

### 方案 B：在 query seam 定义 PackageGraph DTO，并在 Neo4j adapter 映射

在 `pkg/graph/query` 新增 `PackageGraphData`、`PackageNodeData`、`PackageEdgeData`，让 `GraphBrowseReader.PackageGraph` 返回 query DTO。Neo4j adapter 负责从 `neo4jclient.PackageGraphData` 映射到 query DTO。

- 优点：PackageGraph ownership 与 ProjectGraph/LayoutCommunities 对齐；存储 DTO 集中在 adapter 内；fake 和 API 测试只依赖 query seam。
- 缺点：新增一层同形映射，需要测试防止漏字段。

## 最终方案

采用方案 B。本轮只收口 PackageGraph，不处理 PackageStructure，避免一次性修改 GraphBrowse 剩余全部遗留面导致验证范围扩大。

## 实施切片

1. 在 `pkg/graph/query/graph_browse.go` 新增 PackageGraph query DTO，并修改 interface 返回类型。
2. 在 `pkg/graph/query/neo4jstore` 新增 PackageGraph adapter mapping 与字段保持测试。
3. 修改 memstore fake 和相关测试夹具，使用 query DTO。
4. 运行静态搜索，确认 PackageGraph 的 Neo4j DTO 只留在 Neo4j adapter 映射层。
5. 运行目标测试和构建。

## 变更点

- `pkg/graph/query/graph_browse.go`
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
- `pkg/graph/query/neo4jstore/package_graph_adapter.go`
- `pkg/graph/query/neo4jstore/package_graph_adapter_test.go`
- `pkg/graph/query/memstore/graph_browse_fake.go`
- `pkg/graph/query/memstore/graph_browse_fake_test.go`
- `pkg/api/graph/graph_browse_readmodel_test.go`

## 接口和数据结构

- `GraphBrowseReader.PackageGraph` 从 `*neo4jclient.PackageGraphData` 改为 `*query.PackageGraphData`。
- `PackageGraphData` 字段保持与当前 service 所需字段一致。
- HTTP `PackageGraphResponse` 不变。

## 兼容性

这是内部 Go interface 变更，不改变 HTTP 路由或 JSON schema。外部调用者不受影响。

## 回滚方案

回滚本 commit 即可恢复 PackageGraph 透传 Neo4j DTO。因为不涉及数据库、接口协议或部署配置，回滚风险较低。

## 验证方案

- 静态搜索确认 PackageGraph seam 不再泄漏 Neo4j DTO。
- 运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`。
- 运行 `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
- 运行 `go build ./cmd/server`。
- 运行 `git diff --check`。
