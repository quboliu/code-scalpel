# 02 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
  - 页面当前只调用 `fetchMapGeoJSON(projectId)`。
  - 成功后调用 `buildUaCardsModel(geojson)` 得到 `CardsGraphModel`。
  - 渲染 `CardsGraphView`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
  - 当前用 `buildCardsKnowledgeGraph(model)` 从本地 Cards 模型投影 Knowledge 图。
  - Knowledge 分支把投影图传给 `CardsKnowledgeGraphCanvas`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeAdapter.ts`
  - 已有 UA 原生 Knowledge Graph 到 `CardsKnowledgeGraph` 的 adapter。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards.ts`
  - 已有原生 UA graph runtime guard。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi.ts`
  - 已有 API base、auth header、map geojson fetch helper 和错误类型。
- `pkg/api/graph/handler.go`
  - 已有 `/projects/:id/graph/map/geojson` 等 graph 路由。
  - 任务开始时没有 `/projects/:id/graph/knowledge`。

## 关键路径

```text
CardsGraphPage
  -> fetchMapGeoJSON(projectId)
  -> buildUaCardsModel(geojson)
  -> CardsGraphView(model)
  -> buildCardsKnowledgeGraph(model)
  -> CardsKnowledgeGraphCanvas
```

## 已知问题

- Knowledge 视图入口已经存在，但默认数据仍是结构投影，不是真正 UA 原生 knowledge graph。
- 原生 adapter 已经完成，但尚未接入 UI 加载链路。
- 当前没有确认后端是否已有稳定原生 Knowledge Graph endpoint。
- 调研确认没有现成 UA 原生 Knowledge Graph endpoint；如果前端直接请求未来路径，真实浏览器会把 404 记为 console error。

## 上下游影响

- 上游: map/geojson 是当前页面必需数据源，不能被可选 knowledge 源拖垮。
- 下游: `CardsKnowledgeGraphCanvas` 已经只依赖 nodes/edges，可直接消费 adapter 输出。
- 测试: 需要覆盖 helper fallback 与 `CardsGraphView` 数据优先级。
