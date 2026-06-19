# 02 现状分析

## 1. 当前实现位置

- `CardsGraphView.tsx`
  - `pathFinderCandidates = viewNodes.filter((node) => !node.hidden)`。
  - `CardsPathFinderModal` 收到 `nodes={pathFinderCandidates}` 与 `edges={viewEdges}`。
- `CardsPathFinderModal.tsx`
  - props 强绑定 `Node<CardsNodeData>[]` 与 `CardsFlowEdge[]`。
  - 下拉 label 通过 `nodeOptionLabel(node)` 从 `node.data` 读取。
- `cardsPathFinder.ts`
  - `selectablePathNodes(nodes)` 过滤 hidden node。
  - `findShortestVisiblePath(edges, fromNodeId, toNodeId)` 对 `CardsFlowEdge[]` 做无向 BFS。
- `CardsKnowledgeGraphCanvas.tsx`
  - KnowledgeGraph 使用独立 `ReactFlowProvider` 和独立 node/edge 类型。
- `CardsDomainGraphCanvas.tsx`
  - Domain view 内部维护 `activeDomainId` 与 layout slice，外层 `CardsGraphView` 当前拿不到 active slice。

## 2. 当前调用链

1. 用户点击 Header/Mobile 中的 PathFinder。
2. `useCardsPathFinder` 打开 modal。
3. modal 固定收到 structural `viewNodes/viewEdges`。
4. 用户选择 from/to 后，`findShortestVisiblePath` 查 structural 边。
5. 结果写入 `pathFinderResult`，structural canvas 根据 `pathFinderNodeIds/pathFinderEdgeIds` 高亮。

## 3. 问题根因

根因不是最短路算法，而是 PathFinder 数据源没有 active-view 抽象。Modal 直接依赖 structural ReactFlow 类型；`CardsGraphView` 也没有根据 `graphViewMode` 切换 path source。Knowledge/Domain 模式只是换了 canvas，PathFinder 仍查旧 structural 图。

## 4. 与 UA 原生差异

UA 交互语义是面向当前 knowledge graph/dashboard state。Cards 当前 UI 文案已经写“current view”，但数据源没有跟随 active view，属于交互语义不一致。

## 5. 可用基础

- `CardsKnowledgeGraph` 已有 `nodes`、`edges`、`nodeById`、`stats`。
- `CardsKnowledgeGraphCanvas` 的 node id / edge id 与 `CardsKnowledgeGraph` 保持一致。
- `PathFinderResult` 只是 `{ nodeIds, edgeIds }`，可复用于 knowledge id。

## 6. 结论

本轮应先抽象通用 path source，让 structural 和 knowledge 共享 modal 与 BFS。Domain 因 active slice 状态不在外层，不能继续返回错误 structural 路径，应先明确禁用。
