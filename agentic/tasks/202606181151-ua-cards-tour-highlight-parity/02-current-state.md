# 现状分析

## UA 实现

关键位置：

- `store.ts`：`startTour` / `setTourStep` / `nextTourStep` / `prevTourStep` 会维护 `tourHighlightedNodeIds`。
- `GraphView.tsx`：`TourFitView` 监听 `tourHighlightedNodeIds`，等待 highlighted 节点出现在 React Flow 内部节点表后再 `fitView({ nodes })`。
- `GraphView.tsx`：节点 overlay 中设置 `isTourHighlighted`。
- `GraphView.tsx`：定位期间通过 `tourFitPending` 显示 `Locating tour highlight...`。

## 本地实现

关键位置：

- `useCardsTour.ts`：只维护 `tourActive` 和 `tourIndex`，并调用 `focusProjectNode(model.layers[nextIndex].nodeId)`。
- `CardsGraphView.tsx`：把 `tourActive`、`tourIndex` 传入侧栏和画布。
- `CardsGraphCanvas.tsx`：有 tour 底部浮层，但没有独立 tour highlighted ids，也没有 tour fit pending。
- `CardsNodes.tsx`：支持 selected / neighbor / search / path hit，没有 tour hit。

## 差距

- 没有独立的 tour highlight 数据结构，tour 只是复用 selected node。
- 没有等待节点测量后再 fit highlighted nodes 的逻辑。
- selected fit 可能会和未来 tour fit 抢 viewport。
- 没有 tour pending overlay。

## 关键约束

- 本地 tour step 目前是 `model.layers`，因此 highlighted ids 可先定义为当前 layer 的 `nodeId`。
- 本地不使用 UA container auto-expand；Cards 的层级是 layer → package → file/symbol，因此本切片不做容器借用展开。
- 本地已有 `nodePathHit` 绿色样式，tour 需要独立样式，避免和路径查找混淆。
