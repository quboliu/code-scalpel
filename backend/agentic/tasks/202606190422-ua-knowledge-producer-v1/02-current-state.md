# 02 现状分析

## 当前实现位置

- `pkg/api/graph/knowledge_graph.go`
  - 当前 `GetCardsUaKnowledgeGraph` 只做鉴权，然后返回 `ErrCardsUaKnowledgeGraphNotAvailable`，handler 转成 204。
- `pkg/api/graph/service.go`
  - `GetProjectGraph(ctx, projectID, userID, maxNodes)` 已经从 Neo4j 读取通用 graph，并带版本缓存。
- `pkg/api/graph/dto.go`
  - `GraphResponse` 包含 `GraphNode` 和 `neo4j.Edge`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts`
  - 前端已定义 UA graph contract。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeApi.ts`
  - 前端已优先请求 `/graph/knowledge`，204 时回退本地投影。

## 当前关键路径

```text
CardsGraphPage
  -> fetchMapGeoJSON
  -> fetchOptionalCardsUaKnowledgeGraph
  -> /api/v1/projects/:id/graph/knowledge
  -> 当前返回 204
  -> CardsGraphView fallback 到 buildCardsKnowledgeGraph(model)
```

## 已知能力

- 后端有 `GetProjectGraph` 可从 Neo4j 返回节点、边、graph version、layout version。
- 前端 adapter 已能校验并转换合法 `CardsUaKnowledgeGraph`。
- 真实浏览器验证中 204 端点不会产生 console error。

## 当前缺口

- 缺后端 producer，把 Neo4j graph 事实源转换为 UA KnowledgeGraph 读模型。
- 缺后端 producer 测试。
- 缺前端真实 native source 路径的回归验证。
