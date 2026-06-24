# 需求分析

## 背景

Graph readmodel seam 已逐步从 Neo4j client DTO 收口到 `pkg/graph/query`。当前 `pkg/api/graph` 仍有 API response DTO 直接引用 `pkg/graph/neo4j` 的 `Node` / `Edge`，导致外层响应接口继续知道持久化层 DTO。

## 目标

- 让 `GraphResponse` 的 edge DTO 归属 `pkg/api/graph`。
- 让 `QAGraphData` 使用 query-owned graph DTO，而不是 Neo4j DTO。
- 保留现有 JSON 字段形状：`id/type/name/properties` 与 `source/target/type/properties` 不变。
- 删除已无调用者的 Neo4j graph node projection helper。

## 非目标

- 不改 Neo4j 查询实现。
- 不改 graph browse / knowledge / QA 的业务语义。
- 不处理 `unified_qa_panels` 中对 legacy Neo4j typed tool result 的兼容分支。
- 不处理 Dependabot 漏洞告警。

## 用户故事

- 作为维护者，我希望 API graph response seam 不再暴露 Neo4j DTO，这样替换 graph store 或调整 Neo4j DTO 时，API 层不需要被动改动。
- 作为测试编写者，我希望响应 DTO 的 JSON shape 可直接在 API 包内验证，不需要引入持久化层类型。

## 输入输出

- 输入：`query.GraphData`、`query.GraphNode`、`query.GraphEdge`。
- 输出：`GraphResponse` / `QAGraphData` 的 JSON 响应，字段名保持兼容。

## 影响范围

- `pkg/api/graph/dto.go`
- `pkg/api/graph/query_graph_projection.go`
- `pkg/api/graph/service.go`
- `pkg/api/graph/knowledge_graph_builder.go`
- 相关 graph API 测试

## 约束

- 必须先落需求、现状、设计文档，再改代码。
- 不扩大为底层 Neo4j adapter 重构。
- 变更后 `pkg/api/graph` 的生产代码中不应为了 GraphResponse/QAGraphData 导入 Neo4j DTO。

## 风险

- 如果误改 JSON shape，会影响前端 graph / QA 面板。
- 如果遗漏测试夹具，会造成编译失败。

## 验收

- `GraphResponse.Edges` 不再是 `[]neo4j.Edge`。
- `QAGraphData.Nodes/Edges` 不再是 `[]neo4j.Node` / `[]neo4j.Edge`。
- `pkg/api/graph/query_graph_projection.go` 不再需要把 query DTO 倒回 Neo4j DTO。
- 目标测试与构建通过。
