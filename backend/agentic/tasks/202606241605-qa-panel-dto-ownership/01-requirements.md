# 需求分析

## 背景

Graph readmodel seam 已逐步收口到 `pkg/graph/query`。当前 QA side-panel accumulator 仍在 `unified_qa_panels.go` 中 type-switch Neo4j typed result，例如 `[]neo4jclient.PackageSummary`、`[]neo4jclient.CallerInfo` 等。这与现有 agent graph tools 的实际返回类型不一致：tools 已经通过 query readers 返回 `query.*` DTO。

## 目标

- QA panel accumulator 不再 import 或 type-switch `pkg/graph/neo4j` DTO。
- `list_packages`、`get_callers` / `get_callees`、`get_implementations`、`get_interfaces_of` 的 panel 映射改为使用 query-owned DTO。
- 保留现有 retrieval / graph / pipeline panel 行为与 JSON shape。
- 测试夹具改用 query DTO，验证 source、graph node、subgraph edge、pipeline 行为不退化。

## 非目标

- 不改 agent tool 的执行接口。
- 不改 readmodel adapter。
- 不改 `execute_cypher` 对 Neo4j serialized map shape 的解析逻辑；这是 Cypher row 的 wire shape，不是 typed result DTO。
- 不处理 Dependabot 漏洞告警。

## 用户故事

- 作为维护者，我希望 QA side-panel 只依赖 query-owned typed result，这样 Neo4j DTO 调整不会影响 API panel 构造。
- 作为测试编写者，我希望 panel 测试使用与 agent tools 一致的 query DTO，而不是旧持久化 DTO。

## 输入输出

- 输入：`agent.StepCompleteData.Result` 中的 query-owned DTO 和 `*query.CypherQueryResult`。
- 输出：QA SSE panel events：`retrieval`、`graph`、`pipeline`、`done`，字段 shape 不变。

## 影响范围

- `pkg/api/graph/unified_qa_panels.go`
- `pkg/api/graph/unified_qa_panels_test.go`

## 约束

- 遵守 ADR 0016 零功能损失原则。
- 不把本切片扩大到底层 Neo4j adapter 或 agent loop。
- 先完成任务文档，再改代码。

## 风险

- 若字段映射不等价，QA side-panel 的 source 或 graph node 可能丢信息。
- 若误删 Cypher serialized map 解析，会影响 query-returning relationship row 的 graph edge 面板。

## 验收

- `unified_qa_panels.go` 不再 import `pkg/graph/neo4j`。
- `unified_qa_panels.go` 不再出现 `neo4jclient.*` typed result 分支。
- QA panel 相关测试通过。
- 目标回归和构建通过。
