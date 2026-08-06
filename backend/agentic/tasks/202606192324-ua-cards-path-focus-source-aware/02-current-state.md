# 现状分析：UA Cards Path / Focus source-aware parity

## 当前实现位置

- `lib/cardsPathFinder.ts` 提供三类 source builder 和 BFS：`buildStructuralPathSource`、`buildKnowledgePathSource`、`buildDomainPathSource`、`findShortestVisiblePath`。
- `lib/cardsViewTypes.ts` 中 `PathFinderResult` 目前只有 `nodeIds` / `edgeIds`，没有 source 信息。
- `components/hooks/useCardsPathFinder.ts` 只保存一个全局 path result，并直接导出 `pathFinderNodeIds` / `pathFinderEdgeIds`。
- `components/CardsPathFinderModal.tsx` 从 `CardsPathSource` 渲染节点选择器，计算结果后 `onResult(result)`，点击步骤时只 `onReveal(nodeId)`。
- `components/CardsGraphView.tsx` 根据 `graphViewMode` 构造 `pathFinderSource`，但仍把全局 `selectedNodeId` 直接传给 modal，并把 path ids 直接用于当前 canvas。

## UA 参考实现

UA `PathFinderModal` 是单 active graph 模型：直接从 store 的 `graph.nodes` / `graph.edges` 做双向 BFS，点击步骤时 `selectNode(nodeId)`。Code Scalpel 已拆成 structural / domain / knowledge 三个 source，因此不能照搬单图状态，必须在本仓库的 source/result/hook 接线层补 source-aware 合同。

## 关键路径

1. `CardsGraphView` 根据 active view 构造 `CardsPathSource`。
2. `CardsPathFinderModal` 基于 source 节点和边计算最短路径。
3. 结果进入 `useCardsPathFinder`，再被 structural / knowledge canvas 使用作 path highlight。
4. 点击结果步骤后进入 GraphView 的 reveal/focus 流程。

## 已知问题

- `PathFinderResult` 不携带 source，切换 source 后旧结果无法判断是否仍属于当前 source。
- hook 对任何 active view 都返回旧 path ids，存在跨 source 高亮污染风险。
- modal 只接收一个 `selectedNodeId`，domain / knowledge 下可能拿到 structural selected id；domain native graph 还可能通过 `data.sourceNodeId` 映射到真实 domain node。
- modal reveal 只传 node id，父层无法知道应该回到哪个 source。
- 直接 `setGraphViewMode` 后立即调用 `focusProjectNode` 会使用旧闭包里的 view mode，需要等待 active view 切换提交后再 reveal/focus。

## 上下游影响

- Structural canvas 已消费 `pathFinderNodeIds` / `pathFinderEdgeIds`。
- Knowledge canvas 已消费 `pathNodeIds` / `pathEdgeIds`。
- Domain canvas 当前没有 path highlight props；本任务先保证 domain result source-aware、reveal 正确、不会污染其他 source。
- Search / Tour / Learn / Export / Command / 移动端不在本任务范围内。
