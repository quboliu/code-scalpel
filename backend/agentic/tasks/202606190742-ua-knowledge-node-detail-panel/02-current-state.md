# 02 现状分析

## 当前接线

- `CardsGraphView` 使用一个 `selectedNodeId` 管理结构图和 Knowledge 画布选中态。
- `selectedSelection` 来自 `model.nodeToSelection.get(selectedNodeId)`。
- `CardsSidebar` 只接收 `selection: CardsSelection | null`。
- native Knowledge 节点的 ID 不在 `model.nodeToSelection` 中，因此点击后 sidebar 会显示 persona 面板或项目概览。

## Knowledge 节点数据

- `CardsKnowledgeNode` 当前字段：`id/sourceNodeId/kind/label/subtitle/detail/communityId/.../degree`。
- `cardsUaKnowledgeAdapter` 从 UA node 投影到 `CardsKnowledgeNode` 时只保留 `knowledgeMeta.category/content` 等派生结果，没有保留完整 `knowledgeMeta`。
- `CardsKnowledgeGraphCanvas` 卡片展示 `kind/degree/label/summary`。

## 前端调研结论

- `article/source` 类型已经可渲染。
- `knowledgeMeta.excerpt/path/assetKind` 需要 adapter 显式保留，或 sidebar 无法展示。
- 最小改动点：
  - 扩展 `CardsKnowledgeNode`。
  - 在 `cardsUaKnowledgeAdapter` 中保留 native metadata。
  - 新增 `CardsKnowledgeInfoPanel`。
  - `CardsGraphView` 在 Knowledge 模式下把 selected knowledge node 传给 sidebar。
