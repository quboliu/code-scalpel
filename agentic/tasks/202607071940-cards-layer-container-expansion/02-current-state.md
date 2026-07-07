# Cards Layer Container Expansion 现状

## 已有深 Module

- `cardsLayerContainers.ts`：负责把 package slice 投影成 container slice。
- `cardsContainerViewport.ts`：负责从 viewport 中找可见 container。
- `cardsContainerSearch.ts`：负责 container child 命中和 child → container 查询。

## 仍在 GraphView 的实现细节

- `expandedLayerContainerIdsByLayer` 和 `pendingContainerFocusId` 当前由 `useCardsWorkspaceState` 暂存；
- `autoExpandedLayerContainerIdsByLayerRef` / `manualCollapsedLayerContainerIdsByLayerRef` 留在 GraphView；
- `toggleLayerContainer`、`expandLayerContainerForSelection`、`handleLayerContainerZoom` 都在 GraphView 内部；
- GraphView 需要知道 layer container 手动折叠和自动展开的内部规则。

## 判断

`buildCardsLayerContainerSlice` 已有布局 Interface，但 expansion 行为还没有自己的 Module。删除这段 Module 后，toggle、reveal、zoom auto-expand 的复杂度会回到 GraphView，因此它值得成为独立 hook。
