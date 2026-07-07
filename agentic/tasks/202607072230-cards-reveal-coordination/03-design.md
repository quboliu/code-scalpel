# Cards Reveal Coordination 设计

## Module

新增 `components/hooks/useCardsRevealCoordinator.ts`。

## Interface

输入：

- `model`；
- `graphViewMode`；
- `knowledgeGraph` / `domainGraph`；
- navigation callbacks：`revealSelection`、`revealNode`、`focusProjectNode`；
- feature callbacks：`applyDetailLevel`、`expandLayerContainerForSelection`、`closeSearch`。

输出：

- `revealKnowledgeNode`；
- `revealDomainNode`；
- `revealSelectionWithDetail`；
- `revealNodeWithDetail`；
- `revealTourReference`；
- `revealSearchResult`；
- `revealProjectNode`（供 PathFinder controller 使用）。

## 行为保持

- `revealSelectionWithDetail()`：
  - symbol selection 先 `applyDetailLevel('symbol')`；
  - 再 `expandLayerContainerForSelection(selection)`；
  - 最后 `revealSelection(selection, nodeId)`。
- `revealNodeWithDetail()`：
  - node id 可映射到 selection 时走 selection reveal；
  - 否则走 navigation 的 `revealNode(nodeId)`。
- `revealTourReference()`：
  - source 不等于当前 view 时 no-op；
  - structural 走 structural reveal；
  - knowledge/domain 仅在当前 graph 存在该 node 时 focus。
- `revealSearchResult()`：
  - selection 优先；
  - knowledge 直接 focus；
  - domain 若 native graph 含目标则 focus，否则 structural fallback；
  - 无论分支如何，最后 `closeSearch()`。
