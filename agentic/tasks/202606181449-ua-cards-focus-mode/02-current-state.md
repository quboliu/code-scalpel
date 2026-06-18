# 现状分析

## UA 当前实现

UA 源码中：

- `store.ts` 定义 `focusNodeId` 和 `setFocusNode`。
- `NodeInfo.tsx` 在节点标题旁提供 Focus/Unfocus 按钮。
- `GraphView.tsx` 在 layer detail 中用 focus 节点的一跳邻居收窄 `filteredGraphNodes` 和 `filteredGraphEdges`。
- `GraphView.tsx` 在画布顶部显示 “Showing neighborhood” 浮层，点击后清空 focus。

## 本项目当前实现

- `CardsGraphView` 已经计算：
  - `baseNodes`：筛选和 package detail 展开后的节点。
  - `displayGraphEdges`：投影/聚合后的当前可见边。
  - `selectionNodes` / `selectionEdges`：选中节点的一跳高亮集合。
- `InfoPanel` 只显示节点信息、指标、源码位置、关系列表，没有 focus 按钮。
- `CardsGraphCanvas` 只显示图例、breadcrumb、graph hint、tour 浮层，没有 focus 状态浮层。

## 问题

- 选中节点只会 dim 非邻居节点，无法真正隔离一跳邻域。
- 用户在大图里排查一跳关系时，仍会被大量背景节点干扰。
- 这与 UA 原生 `Focus` 操作不一致。

## 可复用点

- 一跳邻居计算已经有 `buildAdjacency`。
- 当前图可见节点集合和边集合都已集中在 `CardsGraphView` 里计算。
- CSS 已有 `panelActionButton` 和 `tourFloating` 可借鉴，不需要新增复杂组件体系。
