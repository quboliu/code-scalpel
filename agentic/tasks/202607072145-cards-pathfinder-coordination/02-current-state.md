# Cards PathFinder Coordination 现状

## 当前结构

- `useCardsPathFinder` 管 PathFinder open/result/highlight set；
- `cardsPathFinder.ts` 管 source adapter 和 BFS；
- `CardsGraphView.tsx` 仍直接负责：
  - structural / knowledge / domain source 选择；
  - selected node 到 path node 的解析；
  - `focusedNodeId`、`graphViewMode`、`sliceKey` 变化时关闭 PathFinder；
  - `PathFinderRevealRequest` 的 pending state；
  - 跨 view reveal 时先切 view，再执行 reveal。

## 问题

- **Interface 偏浅**：GraphView 需要知道 PathFinder source adapter、reset ordering、pending reveal ordering；
- **Locality 不足**：上一个切片已经证明 source identity 变化会影响 Modal result，相关规则分散在 GraphView 与 hook；
- **测试面偏散**：现有测试分别覆盖 hook result、Modal reveal、parity smoke，但没有直接覆盖 controller 的 reveal coordination。

## 约束

- 不改 `CardsPathFinderModal` UI；
- 不改 BFS 与 source adapter 行为；
- 不引入全局 store，当前没有第二个 adapter 需要共享 PathFinder session。
