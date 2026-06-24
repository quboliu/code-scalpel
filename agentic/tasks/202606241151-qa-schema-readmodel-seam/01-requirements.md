# 需求分析：QA schema readmodel seam 收口

## 背景

Graph API 的 query readmodel seam 已连续收口 Graph browse、Insights、QA subgraph 等路径。当前 `pkg/api/graph/service.go` 中剩余的 `s.neo4jClient` query 直连是：

- `askQuestionCypherOnly` 直接调用 `s.neo4jClient.GetGraphSchema`

这条路径用于构造 text-to-Cypher fallback 的 QA system prompt。它是 graph readmodel 的只读查询能力，不应继续散落在 Graph HTTP service 中。

## 目标

- 新增 `query.GraphSchemaReader`，提供项目级 graph schema 文本读取能力。
- 新增生产 `neo4jstore.GraphSchemaAdapter`，委托现有 Neo4j client 方法。
- 新增 `memstore.GraphSchemaFake`，支持 schema fixture、错误注入和调用记录。
- 将 `askQuestionCypherOnly` 改为通过 injected schema reader 读取 schema。
- 保持 schema 读取失败时 fallback 到 `"Schema unavailable"` 的 best-effort 行为。
- 消除 `pkg/api/graph/service.go` 中最后一个 `s.neo4jClient` query 直连。

## 非目标

- 不改 `buildQASystemPrompt` 的 prompt 内容。
- 不改 Cypher 生成、sanitize、raw Cypher 执行和 QA response DTO。
- 不迁移 `analysis_handler.go` 对 `service.neo4jClient` 的分析/写入桥接。
- 不移动 `neo4j.Client.GetGraphSchema` 的实现。
- 不引入真实 Neo4j 集成测试。

## 用户故事

- 作为维护者，我希望 text-to-Cypher fallback 的 schema prompt 读取通过 readmodel seam 注入，让 Graph service 不需要知道 Neo4j client 方法。
- 作为测试维护者，我希望可以用 fake schema reader 验证 QA prompt 是否包含项目 schema，而不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetGraphSchema(ctx, projectID)`。
- 输出：新的 `query.GraphSchemaReader`、Neo4j Adapter、memstore fake、Graph service 调用路径。

## 影响范围

- `pkg/graph/query/schema.go`
- `pkg/graph/query/neo4jstore/schema_adapter.go`
- `pkg/graph/query/memstore/schema_fake.go`
- `pkg/graph/readmodel/model.go`
- `pkg/api/graph/service.go`
- 相关测试

## 约束

- schema 读取失败或 reader 未注入时，QA 不应直接失败；继续使用 `"Schema unavailable"`。
- `askQuestionCypherOnly` 的 LLM provider 前置检查不变。
- task-id、目录名、commit message 必须一致。
- 本切片不扩大到 analysis handler 或 worker 写入路径。

## 风险

- 新增 ReadModel Interface getter 会影响 service 测试 fake。
- 若 nil reader 处理不当，可能把原本可 fallback 的 QA 路径变成 hard failure。
- fake LLM 测试需要避开 raw Cypher 执行，否则会引入不必要的 RawReader 依赖。

## 验收标准

- `pkg/api/graph/service.go` 不再出现 `s.neo4jClient.GetGraphSchema`。
- `askQuestionCypherOnly` 可通过 injected schema reader 构造 system prompt。
- schema reader 错误或缺失时，system prompt 包含 `"Schema unavailable"`，且 QA 仍可返回。
- 相关 Go 测试、server build、cmd build 通过。
