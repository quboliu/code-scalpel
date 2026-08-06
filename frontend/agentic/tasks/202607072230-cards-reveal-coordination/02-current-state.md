# Cards Reveal Coordination 现状

## 当前结构

`CardsGraphView.tsx` 直接持有多组 reveal callback：

- `revealKnowledgeNode` / `revealDomainNode`；
- `revealSelectionWithDetail`；
- `revealNodeWithDetail`；
- `revealTourReference`；
- `CardsSearchBar.onReveal` 内联分支；
- PathFinder controller 依赖 `revealStructuralNode` / `revealProjectNode` callback。

## 问题

- **Interface 偏浅**：GraphView 需要知道每种入口的 reveal ordering；
- **Locality 不足**：symbol detail 提升、container 展开、domain fallback、search close 分散在不同 inline callback；
- **测试面偏 UI**：parity smoke 覆盖 search reveal，但 reveal ordering 本身缺少 hook 级测试。

## 约束

- 不改 `useCardsNavigation` 的 state model；
- 不改 `CardsSearchBar`、`CardsSidebar`、PathFinder Modal 的 props contract；
- 不引入全局 store。
