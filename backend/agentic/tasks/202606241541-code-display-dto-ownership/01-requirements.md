# 需求分析

## 背景

GraphBrowse 与 InsightReader 的 readmodel DTO ownership 已收口到 `pkg/graph/query`。当前最明显的剩余泄漏是 `CodeDisplayReader`：它仍使用 `pkg/graph/neo4j` 的 `CodeDisplayBudget` 与 `CodeDisplayProjection`，导致 API code graph builder、service、memstore fake 和测试夹具继续依赖 Neo4j projection DTO。

## 目标

- 将 `CodeDisplayReader` 的 budget 和 projection 改为 query-owned DTO。
- 将 Neo4j `CodeDisplayProjection` 到 query DTO 的映射集中在 `pkg/graph/query/neo4jstore` adapter 内。
- 让 API code graph builder 与 memstore fake 不再依赖 Neo4j CodeDisplay projection/budget。
- 保持 `/graph/code` HTTP response schema、cache signature 语义与现有行为不变。

## 非目标

- 不修改 Neo4j CodeDisplay projection 的查询、采样和组装逻辑。
- 不修改 Cards UA CodeGraph response DTO。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Cards native CodeGraph 的开发者，我希望 API builder 只依赖 query seam 的 projection DTO，使 Neo4j projection 字段变化集中在 adapter 内处理，并让测试夹具不用构造存储 DTO。

## 输入输出

- 输入：`projectID` 与 `CodeDisplayBudget`。
- 输出：query-owned `CodeDisplayProjection`，包含节点、关系边、package imports、membership map、采样诊断和预算信息。
- 外部 HTTP 输出保持现有 CodeGraph JSON 不变。

## 影响范围

- `pkg/graph/query/code_display.go`：定义 query-owned budget/projection DTO，并修改 `CodeDisplayReader` interface。
- `pkg/graph/query/neo4jstore/code_display_adapter.go`：新增 Neo4j DTO 到 query DTO 的映射。
- `pkg/graph/query/memstore/code_display_fake.go` 与测试：切换到 query DTO。
- `pkg/api/graph/code_graph.go`：使用 query budget/default/signature。
- `pkg/api/graph/code_graph_builder.go`：builder 入参改为 query projection。
- `pkg/api/graph/code_graph_test.go`：测试夹具切换到 query DTO。

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 不改变 HTTP route、状态码、ETag/cache 行为或 JSON 字段。
- 映射测试必须覆盖 projection 主要字段：nodes、relation edges、package imports、membership maps、display degree、selection reason、budget、truncated、totals、import available。
- 提交 message 必须包含一致的 `task:`。

## 风险

- CodeDisplay projection 字段多，漏映射会导致 CodeGraph 节点归组、依赖边、诊断或采样说明不正确。
- Budget `Signature()` 若与旧语义不一致，会导致缓存 key 变化不符合预期。
- Builder 从 Neo4j node DTO 改为 query node DTO 后，需要保留 properties、type、name 与 ID 的语义。

## 验收标准

- `CodeDisplayReader.ReadCodeDisplayProjection` 使用 query-owned `CodeDisplayBudget` 与 `CodeDisplayProjection`。
- API code graph builder、service 和 memstore fake 不再为 CodeDisplay import Neo4j projection/budget DTO。
- `neo4jstore` adapter 有 CodeDisplay projection 字段保持测试。
- 目标测试、宽范围 API/agent 测试、server 构建与 diff 检查通过。
