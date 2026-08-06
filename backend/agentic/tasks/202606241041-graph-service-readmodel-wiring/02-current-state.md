# 现状分析：Graph HTTP service 仍直接构造 query Adapter

## 当前实现位置

- `pkg/graph/readmodel/model.go` 当前提供 `SearchReader`、`InsightReader`、`TraversalReader`、`RawReader`，尚未提供 `CFGReader`。
- `pkg/graph/query/cfg.go` 已定义 `query.CFGReader`。
- `pkg/graph/query/neo4jstore/cfg_adapter.go` 已提供生产 `CFGAdapter`。
- `pkg/api/graph/service.go` 仍直接 import `neo4jstore`。

## 直接构造点

- `ExecuteQuery`：`neo4jstore.NewRawAdapter(s.neo4jClient).RawCypher(...)`
- `askQuestionRAG`：RAG 结果含 Cypher 时直接构造 RawAdapter 执行。
- `askQuestionCypherOnly`：legacy text-to-Cypher QA 直接构造 RawAdapter 执行。
- `GetFunctionCFG`：直接构造 CFGAdapter 查询函数 CFG。

## 关键路径

1. `pkg/api/router.go` 创建 `graphReadModel := readmodel.NewNeo4j(r.neo4jClient)`。
2. router 创建 `graphService := graph.NewService(...)`。
3. Graph HTTP handler 调用 Graph service 方法。
4. Graph service 方法内部直接构造 `neo4jstore` Adapter。

## 已知问题

- Graph service 同时承担 HTTP 业务逻辑和生产 Adapter 装配，Locality 不清。
- `CFGReader` seam 只有生产 Adapter，没有 memstore fake，测试 seam 不够完整。
- 如果 Neo4j client nil，相关路径旧实现可能 nil panic；更好的行为是明确返回 readmodel 未配置错误。

## 影响上下游

- 上游：router 已经创建生产 readmodel，可直接注入 Graph service。
- 中游：Graph service 只需要 `RawReader` 和 `CFGReader`。
- 下游：handler/DTO/前端 contract 不变。

## 当前不处理的问题

- Graph service 中其他直接使用 `s.neo4jClient` 的读路径仍存在。
- MCP、worker、artifact、lexicon 的 Adapter 泄露仍待后续切片。
