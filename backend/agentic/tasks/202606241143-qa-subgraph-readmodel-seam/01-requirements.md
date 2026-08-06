# 需求分析：QA subgraph readmodel seam 收口

## 背景

Graph API 的 readmodel seam 已连续收口 FileGraph、Graph browse、Insights 等路径。当前 QA 相关路径仍有两处直接读取 Neo4j subgraph：

- unified QA side-panel edge enrichment 直接调用 `s.neo4jClient.GetSubgraphByEntityIDs`
- legacy RAG graph enrichment 直接调用 `s.neo4jClient.GetSubgraphByNames`

这两处都返回 `neo4j.GraphData`，语义上属于 Graph browse / subgraph 读取能力，不应继续散落在 Graph HTTP service 中。

## 目标

- 扩展现有 `query.GraphBrowseReader`，新增按 element id 和按 name 读取 subgraph 的能力。
- 扩展生产 `neo4jstore.GraphBrowseAdapter`，委托现有 Neo4j client 方法。
- 扩展 `memstore.GraphBrowseFake`，支持 QA subgraph fixture、错误注入和入参记录。
- 让 unified QA edge enrichment 不再直接引用 `s.neo4jClient.GetSubgraphByEntityIDs`。
- 让 legacy RAG graph enrichment 不再直接引用 `s.neo4jClient.GetSubgraphByNames`。
- 保持 QA SSE contract、graph panel DTO、legacy RAG fallback 行为不变。

## 非目标

- 不迁移 `GetGraphSchema`。
- 不改 QA prompt、Cypher 生成、RAG pipeline 或 unified loop。
- 不改变 `qaPanels` 的 graph node/edge 映射。
- 不移动 `neo4j.GraphData` DTO ownership。
- 不引入真实 Neo4j 集成测试。

## 用户故事

- 作为维护者，我希望 QA side-panel 的 graph edges 读取通过 readmodel seam 注入，这样 Graph API service 不需要知道 Neo4j client 方法。
- 作为测试维护者，我希望可以用 fake GraphBrowseReader 覆盖 unified QA edge enrichment 和 legacy RAG graph enrichment，而不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetSubgraphByEntityIDs(ctx, projectID, entityIDs)` 与 `GetSubgraphByNames(ctx, projectID, names)`。
- 输出：扩展后的 `query.GraphBrowseReader`、Neo4j Adapter、memstore fake、Graph service 调用路径。

## 影响范围

- `pkg/graph/query/graph_browse.go`
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
- `pkg/graph/query/memstore/graph_browse_fake.go`
- `pkg/api/graph/unified_qa.go`
- `pkg/api/graph/unified_qa_panels.go`
- `pkg/api/graph/service.go`
- 相关测试

## 约束

- unified QA graph edge enrichment 仍只在收集到两个或更多 entity id 时触发。
- legacy RAG enrichment 仍使用 source name / qualified name 候选构造 name-based subgraph 查询。
- reader 未注入时不让 QA 主流程失败；graph enrichment 可缺省为空，维持既有 best-effort 语义。
- 不扩大到 schema/prompt 读取，避免切片过大。

## 风险

- 扩展 `GraphBrowseReader` 会影响生产 Adapter 和 fake。
- `qaPanels` 当前通过函数注入 subgraph fetcher，迁移时要保持其可单测性。
- legacy RAG enrichment 是 best-effort 路径，测试要直接覆盖 `enrichResponseWithGraph`，避免依赖 LLM/RAG pipeline。

## 验收标准

- `pkg/api/graph` 中不再出现：
  - `s.neo4jClient.GetSubgraphByEntityIDs`
  - `s.neo4jClient.GetSubgraphByNames`
- unified QA edge enrichment 通过 injected browse reader 获取 subgraph edges。
- legacy RAG graph enrichment 通过 injected browse reader 获取 name-based subgraph。
- 相关 Go 测试、server build、cmd build 通过。
