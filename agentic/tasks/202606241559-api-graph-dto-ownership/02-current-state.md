# 现状分析

## 当前实现位置

- `pkg/api/graph/dto.go`
  - `GraphResponse.Edges []neo4j.Edge`
  - `QAGraphData.Nodes []neo4j.Node`
  - `QAGraphData.Edges []neo4j.Edge`
- `pkg/api/graph/query_graph_projection.go`
  - `graphEdgesFromQuery` 把 `query.GraphEdge` 映射回 `neo4j.Edge`
  - `graphNodesAsNeo4j` 把 `query.GraphNode` 映射回 `neo4j.Node`
- `pkg/api/graph/knowledge_graph_builder.go`
  - `cardsUaKnowledgeEdgeFromGraphEdge`、`knowledgeEdgeTypeForGraphEdge`、`weightForGraphEdge` 接收 `neo4j.Edge`
- `pkg/api/graph/service.go`
  - QA graph enrichment 使用 `graphNodesAsNeo4j` 和 `graphEdgesFromQuery` 构造 `QAGraphData`

## 关键路径

```text
query.GraphData
  -> graphResponseFromKnowledgeFacts / GetProjectGraph
  -> GraphResponse
  -> BuildCardsUaKnowledgeGraph / BuildCardsUaDomainGraph

query.GraphData
  -> enrichResponseWithGraph
  -> QAGraphData
```

## 已知问题

- API response seam 已有 `GraphNode`，但 edge 仍然借用 `neo4j.Edge`，Interface 不完整。
- QA graph 已经从 `query.GraphData` 取数，却在响应前倒回 Neo4j DTO，形成反向依赖。
- `graphNodesFromNeo4j` / `layoutVersionFromNodes` 已无调用者，是旧 seam 的残留。

## 影响上下游

- 上游 readmodel 已返回 query-owned DTO。
- 下游前端依赖 JSON shape，而不是 Go 类型名；只要字段保持一致，行为应保持兼容。
- `unified_qa_panels` 中 legacy typed result 分支仍依赖 Neo4j DTO，本切片不处理。
