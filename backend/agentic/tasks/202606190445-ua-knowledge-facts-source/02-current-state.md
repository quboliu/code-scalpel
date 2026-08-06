# 02 现状分析

## 当前实现

- `pkg/api/graph/knowledge_graph.go`:
  - handler 负责鉴权、项目 ID 解析、错误映射。
  - service 方法 `GetCardsUaKnowledgeGraph` 当前调用 `s.GetProjectGraph(ctx, projectID, userID, cardsUaKnowledgeMaxNodes)`。
- `pkg/api/graph/knowledge_graph_builder.go`:
  - 将 `GraphResponse` 转为 UA `CardsUaKnowledgeGraphResponse`。
  - 会过滤 dangling edge 与 self-loop。
  - 节点类型映射为 `article/entity/topic`。
  - 边类型映射为 `categorized_under/mentions/builds_on/exemplifies/related/links_to`。
- `pkg/graph/neo4j/client.go`:
  - `GetProjectGraph` 是 UI 抽样查询。
  - 它按 Package / Interface / Struct / Method / Function 分配配额。
  - 它使用 `elementId(n)` 作为 API node ID。

## 问题

`GetProjectGraph` 的定位不是 UA facts source：

- 会遗漏 File、Class、Enum、Constant、Variable 等节点。
- 会按 UI 配额抽样，不保证稳定完整。
- 边只取抽样节点之间的关系，可能弱化真实知识网络。
- node ID 使用 Neo4j `elementId`，不适合作为长期稳定读模型 ID。

## 关键调用链

```text
GET /api/v1/projects/:id/graph/knowledge
  -> graph.Handler.GetCardsUaKnowledgeGraph
  -> graph.Service.GetCardsUaKnowledgeGraph
  -> graph.Service.GetProjectGraph
  -> neo4j.Client.GetProjectGraph
  -> BuildCardsUaKnowledgeGraph
```

目标是改成：

```text
GET /api/v1/projects/:id/graph/knowledge
  -> graph.Handler.GetCardsUaKnowledgeGraph
  -> graph.Service.GetCardsUaKnowledgeGraph
  -> neo4j.Client.GetProjectKnowledgeFacts
  -> BuildCardsUaKnowledgeGraphFromNeo4jData
```

其中 builder 可以继续复用 `GraphResponse`，也可以新增一个轻量 adapter 将 `neo4j.GraphData` 转为 `GraphResponse`。

## 并行调研

已启动 explorer `Rawls` 只读核对 Neo4j schema、稳定 ID、适合输出/跳过的边类型，以及推荐 Cypher。

Rawls 调研结论：

- 所有 IR 节点写成 `:Entity:<语义标签>`，稳定 ID 是 `n.id`。
- `elementId(n)` 是现有 UI / QA 局部图 ID 空间，不应作为 UA facts source 的公开 ID。
- UA KnowledgeGraph 应跳过 `BasicBlock` 节点与 `CFG_*` 边。
- 新查询应放在 `pkg/graph/neo4j/knowledge_facts.go`，返回现有 `GraphData`，service 层再复用 UA builder。
- 边查询应从已选 `nodeIds` 出发，通过 `(project_id,id)` 走索引，避免先扫全项目关系。
