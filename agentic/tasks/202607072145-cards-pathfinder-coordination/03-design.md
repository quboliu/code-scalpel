# Cards PathFinder Coordination 设计

## Module

在 `useCardsPathFinder.ts` 内增加 `useCardsPathFinderController()`：

- 复用现有 `useCardsPathFinder(activeSource)` session；
- 内部构建当前 `CardsPathSource`；
- 内部解析 `pathFinderSelectedNodeId`；
- 内部处理 reset effect；
- 内部持有并消费 pending reveal request。

## Interface

输入：

- 当前 graph view mode；
- locale；
- structural path nodes / edges；
- knowledge graph；
- domain graph；
- selected node id；
- focused node id 与 slice key；
- view 切换、structural reveal、project reveal 三个 callback。

输出：

- `pathFinderOpen`、highlight sets、open/close/reset；
- `pathFinderSource`；
- `pathFinderSelectedNodeId`；
- `handlePathFinderReveal`；
- `setPathFinderResult`。

## 行为保持

- result 仍 fail-closed：只接受 active source 的 PathFinder result；
- source 切换、focus 切换、slice 切换仍关闭 PathFinder；
- structural reveal 走 `revealNodeWithDetail`；
- knowledge/domain reveal 走 `focusProjectNode`；
- source 构建继续使用 structural base projection 的 candidates / edges。
