# 现状分析：QA subgraph readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/unified_qa.go`
  - `relayUnifiedQAEvents` 创建 `qaPanels` 后，如果 `s.neo4jClient != nil`，闭包调用 `GetSubgraphByEntityIDs`。
- `pkg/api/graph/unified_qa_panels.go`
  - `qaPanels.subgraph` 是函数型 seam，供 panel accumulator 在收集到 entity ids 后补 edges。
- `pkg/api/graph/service.go`
  - `askQuestionRAG` 在 answer 和 Cypher 后调用 `enrichResponseWithGraph`。
  - `enrichResponseWithGraph` 从 sources 收集 name，直接调用 `s.neo4jClient.GetSubgraphByNames`。
- `pkg/graph/query/graph_browse.go`
  - `GraphBrowseReader` 已覆盖 project graph、layout communities、package graph、package structure。
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
  - 生产 Adapter 已委托 Neo4j client 的 graph browse 方法。
- `pkg/graph/query/memstore/graph_browse_fake.go`
  - fake 已覆盖 browse 方法，但不支持 subgraph。

## 关键路径

Unified QA graph panel：

1. unified loop stream `step_complete` events。
2. `qaPanels` 从 typed result 收集 graph nodes 与 entity element ids。
3. entity ids 大于等于 2 时调用 `subgraphFetcher`。
4. 将 subgraph edges 合并进 QA graph panel event。

Legacy RAG graph enrichment：

1. `askQuestionRAG` 取得 answer、sources、Cypher rows。
2. `enrichResponseWithGraph` 从 sources 收集 name。
3. name 数量大于等于 2 时调用 name-based subgraph 查询。
4. 将返回 nodes/edges 填入 `QAResponse.Graph`。

## 已知问题

- Graph service 仍知道 Neo4j client 的 subgraph 方法，readmodel seam 不完整。
- QA panel 注释直接写死 "Backed by neo4jClient.GetSubgraphByEntityIDs"，语义已经落后于 readmodel 收口方向。
- legacy RAG enrichment 没有 fake reader 覆盖，只能靠 Neo4j client 或跳过。

## 影响上下游

- 上游：`readmodel.NewNeo4j` 已装配 `GraphBrowseAdapter`。
- 中游：unified QA SSE panel、legacy RAG QAResponse enrichment。
- 下游：前端 QA sources / graph / pipeline 面板。
- 外部 contract：SSE event type、`QAGraphData` JSON shape 不应变化。

## 当前可用测试

- `unified_qa_panels_test.go` 已覆盖 `qaPanels.subgraph` 函数 seam，但没有覆盖 Service 如何注入 fetcher。
- `graph_browse_readmodel_test.go` 已覆盖 browse reader 的 project graph / layout / package graph / package structure。
- 尚缺：GraphBrowseFake 的 subgraph 方法测试。
- 尚缺：Service 用 injected browse reader 进行 unified QA edge enrichment 的测试。
- 尚缺：Service 用 injected browse reader 进行 legacy RAG graph enrichment 的测试。
