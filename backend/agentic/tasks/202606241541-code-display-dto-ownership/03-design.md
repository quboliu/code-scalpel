# 方案设计

## 候选方案

### 方案 A：只迁移 projection，保留 Neo4j budget

让 `ReadCodeDisplayProjection` 返回 query projection，但入参仍用 `neo4jclient.CodeDisplayBudget`。

- 优点：改动较小。
- 缺点：service/cache signature 仍依赖 Neo4j budget，seam 没有完整收口。

### 方案 B：同时迁移 budget 与 projection

在 `pkg/graph/query` 定义 `CodeDisplayBudget`、`CodeDisplayProjection`、`CodePackageDependency`、`CodeProjectionCount`，复用 query-owned `GraphNode` 和 `GraphEdge` 作为 projection 节点与关系边。Neo4j adapter 负责预算转换和 projection 映射。

- 优点：CodeDisplayReader interface 完整归属 query seam；API builder 和 fake 不再依赖 Neo4j projection/budget；locality 最好。
- 缺点：测试 fixture 修改较多，需要 adapter 字段保持测试。

## 最终方案

采用方案 B。Budget 是 CodeDisplayReader interface 的输入，也参与 cache signature；如果不迁移 budget，API service 仍需要知道 Neo4j DTO。

## 实施切片

1. 在 `pkg/graph/query/code_display.go` 定义 query-owned budget/projection DTO 和默认 budget/signature。
2. 修改 `CodeDisplayReader` interface，使用 query budget/projection。
3. 在 `pkg/graph/query/neo4jstore/code_display_adapter.go` 添加 budget/projection 映射。
4. 新增 `code_display_adapter_test.go` 覆盖字段保持。
5. 修改 memstore fake 与 fake 测试。
6. 修改 API service、builder 和 code graph 测试，使用 query DTO。
7. 静态搜索确认 CodeDisplayReader 调用层不再使用 Neo4j CodeDisplay DTO。
8. 运行目标测试和构建。

## 变更点

- `pkg/graph/query/code_display.go`
- `pkg/graph/query/neo4jstore/code_display_adapter.go`
- `pkg/graph/query/neo4jstore/code_display_adapter_test.go`
- `pkg/graph/query/memstore/code_display_fake.go`
- `pkg/graph/query/memstore/code_display_fake_test.go`
- `pkg/api/graph/code_graph.go`
- `pkg/api/graph/code_graph_builder.go`
- `pkg/api/graph/code_graph_test.go`

## 接口和数据结构

- `ReadCodeDisplayProjection(ctx, projectID, query.CodeDisplayBudget) (*query.CodeDisplayProjection, error)`。
- `query.CodeDisplayProjection.Nodes` 使用 `[]query.GraphNode`。
- `query.CodeDisplayProjection.RelationEdges` 使用 `[]query.GraphEdge`，其中 `Source`/`Target`/`Type` 对应原 `SrcID`/`DstID`/`RelType`。
- `query.CodeDisplayBudget.Signature()` 保持 `<maxTotal>-<maxPerPackage>-<minPerPackage>-<policyVersion>`。
- HTTP response 不变。

## 兼容性

这是内部 Go interface 变更，不改变 HTTP route、query string、JSON schema、数据库结构或部署配置。

## 回滚方案

回滚本 commit 即可恢复 CodeDisplayReader 透传 Neo4j DTO。没有数据库和外部协议变更，回滚风险低。

## 验证方案

- 静态搜索确认 API code graph、memstore fake 和 query interface 不再依赖 Neo4j CodeDisplay projection/budget。
- 运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`。
- 运行 `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
- 运行 `go build ./cmd/server`。
- 运行 `git diff --check`。
