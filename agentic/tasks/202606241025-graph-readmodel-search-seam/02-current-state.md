# 现状分析：QA/RAG search read-model 装配分散

## 当前实现位置

- `pkg/graph/query/search.go` 已定义 `query.SearchReader` Interface，契约覆盖 vector search、fulltext search、neighbor expansion。
- `pkg/graph/query/neo4jstore/search_adapter.go` 提供 Neo4j 生产 Adapter。
- `pkg/graph/query/memstore/search_fake.go` 提供内存测试 Adapter，说明 SearchReader seam 已经不是假想 seam。
- `pkg/rag/retriever.go` 已依赖 `query.SearchReader`，RRF 融合逻辑可用 fake 测试。
- `pkg/rag/pipeline.go` 仍在 `NewPipeline` 内部调用 `neo4jstore.NewSearchAdapter(neo4jClient)`。
- `pkg/api/agent_runtime_builder.go` 仍在 Unified QA runtime 内部调用 `neo4jstore.NewSearchAdapter(r.neo4jClient)`。

## 关键路径

1. `pkg/api/router.go` 创建 `graphService`、`filesService`。
2. embedding 和 LLM credential 可用时，router 创建 `rag.NewPipeline(...)` 并注入 `graphService.SetRAGPipeline(...)`。
3. `registerAgentRuntime` 创建 agent engine 和 tool registry。
4. `registerUnifiedQARuntime` 创建 `HybridRetriever` 并注册 `hybrid_retrieve` tool。
5. `HybridRetriever` 通过 `query.SearchReader` 执行 vector/fulltext/neighbor retrieval。

## 已知问题

- `rag.Pipeline` Interface 仍要求调用者传 Neo4j client，并在内部知道 `neo4jstore` Adapter；这让 RAG pipeline 的构造和 graph storage Adapter 耦合。
- Unified QA runtime 作为 API composition root 的子 builder，仍直接 import `neo4jstore`；后续如果 SearchReader Adapter 替换，会出现多个改点。
- Graph read-model 装配没有 canonical Module，导致后续迁移 Traversal/Insight/Raw/CFG 时容易继续散落。

## 影响上下游

- 上游：router 仍持有 Neo4j client，这是当前 server composition root 的事实。
- 中游：readmodel Module 可以集中把 Neo4j client 转为 graph query Interfaces。
- 下游：RAG pipeline 和 Unified QA runtime 只消费 `query.SearchReader`，不直接知道 Neo4j Adapter。

## 当前不处理的问题

- `pkg/api/graph/service.go` 内 Raw/CFG 等调用仍直接创建 `neo4jstore` Adapter。
- `pkg/agent/tools/register.go` 内部分 graph tools 仍直接装配 `neo4jstore`。
- `pkg/mcp/server.go`、`cmd/worker/main.go`、artifact、lexicon 等仍直接依赖 Neo4j。
