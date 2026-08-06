# 现状分析：QA schema readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/service.go`
  - `askQuestionCypherOnly` 检查 `llmProvider` 后，直接调用 `s.neo4jClient.GetGraphSchema(ctx, projectID.String())`。
  - schema 读取失败时记录 warn，并使用 `"Schema unavailable"` 继续构造 prompt。
  - `buildQASystemPrompt` 将 schema 文本拼入 prompt。
- `pkg/graph/neo4j/client.go`
  - `GetGraphSchema` 读取项目级节点类型、关系类型和常用属性，返回一段中文 schema 说明。
- `pkg/graph/readmodel/model.go`
  - 已集中装配 Search、Insights、Traversal、Raw、CFG、Code、MapGeo、Knowledge、Catalog、FileGraph、Browse 等 query Interface。
  - 尚无 schema reader。
- `pkg/api/graph/service_readmodel_test.go`
  - `serviceTestReadModel` 已覆盖现有 ReadModel Interface getter，新增 getter 后需要同步。

## 关键路径

Text-to-Cypher fallback：

1. `AskQuestionWithConversation` 在 unified QA 和 RAG pipeline 不可用时调用 `askQuestionCypherOnly`。
2. `askQuestionCypherOnly` 读取 graph schema。
3. `buildQASystemPrompt(schema)` 生成 QA system prompt。
4. LLM 返回 Cypher block 和自然语言答案。
5. 提取并 sanitize Cypher。
6. 若 Cypher 非空，走 raw Cypher reader 执行查询。

## 已知问题

- Graph service 仍直接知道 Neo4j schema 方法，readmodel seam 不完整。
- `neo4jClient` 为 nil 且 `llmProvider` 可用时，当前实现会存在 nil pointer 风险。
- 没有 fake schema reader 覆盖 QA prompt schema 注入。

## 影响上下游

- 上游：`readmodel.NewNeo4j` composition root。
- 中游：`askQuestionCypherOnly`、`askQuestionCypherOnlyStream`、non-streaming `AskQuestion` fallback。
- 下游：QA answer、Cypher table、前端 query page。
- 外部 contract：HTTP response shape、SSE event shape 和 prompt 输出格式不应变化。

## 当前可用测试

- `unified_qa_fallback_test.go` 覆盖 loop 启动失败时 fallback 到 cypher-only，但 llmProvider 为 nil，不触发 schema。
- 尚缺：schema reader 成功时 prompt 注入测试。
- 尚缺：schema reader 缺失或错误时 `"Schema unavailable"` fallback 测试。
