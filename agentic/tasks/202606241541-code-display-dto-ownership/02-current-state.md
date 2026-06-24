# 现状分析

## 当前实现位置

- `pkg/graph/query/code_display.go` 定义 `CodeDisplayReader`，使用 `neo4jclient.CodeDisplayBudget` 和 `*neo4jclient.CodeDisplayProjection`。
- `pkg/graph/query/neo4jstore/code_display_adapter.go` 直接透传 `ReadCodeDisplayProjection`。
- `pkg/graph/query/memstore/code_display_fake.go` 的 fake fixture 使用 Neo4j projection。
- `pkg/api/graph/code_graph.go` 调用 `csneo4j.DefaultCodeDisplayBudget()`，并把 budget 用于 cache signature 和 reader 调用。
- `pkg/api/graph/code_graph_builder.go` 直接接收 `*csneo4j.CodeDisplayProjection`，并读取 Neo4j `Node`、`RelEdge`、`PackageDependency`、`CodeProjectionCount` 等字段。
- `pkg/api/graph/code_graph_test.go` 使用 Neo4j projection 构造大量 builder fixture。

## 关键路径

1. Handler 处理 `GET /projects/:id/graph/code`。
2. Service 完成项目访问校验和 graph version 获取。
3. Service 构造 CodeDisplay budget 和 cache signature。
4. Service 调用 `codeReader.ReadCodeDisplayProjection(ctx, projectID, budget)`。
5. Builder 将 projection 转成 Cards UA CodeGraph response，并写入 cache。

## 已知问题

- CodeDisplayReader interface 泄漏存储 adapter DTO，query seam 的 interface 仍浅。
- API builder 直接依赖 Neo4j projection，导致 DTO ownership 没有集中在 adapter。
- memstore fake 和 API 测试夹具要构造 Neo4j projection，测试 locality 不足。
- `CodeDisplayBudget.Signature()` 是 cache key 的组成部分，迁移时必须保持语义。

## 上下游影响

- 上游 Neo4j 查询、采样和 projection 组装可保持不变。
- 下游 HTTP CodeGraph response 可保持不变。
- 完成后 CodeDisplayReader 将与 GraphBrowse/Insight 一样使用 query-owned DTO。
