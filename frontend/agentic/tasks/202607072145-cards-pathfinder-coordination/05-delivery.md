# Cards PathFinder Coordination 交付

## 改动

1. `useCardsPathFinder.ts` 新增 `useCardsPathFinderController()`，集中 PathFinder source、selected path node、reset、pending reveal coordination；
2. `CardsGraphView.tsx` 删除 PathFinder builder / pending reveal inline 编排，只保留 session 供 filters reset 与 UI open/close 使用；
3. `useCardsWorkspaceState` 移除 PathFinder pending reveal state；
4. `ua-cards-pathfinder-source-aware.test.tsx` 增加 controller source、focus reset、跨 source reveal 测试；
5. `ua-cards-workspace-state.test.tsx` 收窄为 workspace UI state 测试。

## 结果

- `CardsGraphView.tsx` 从 1042 行进一步降到 1014 行；
- PathFinder coordination 的 locality 提升：source identity、reset ordering、reveal ordering 集中在一个 hook；
- 现有 PathFinder Modal、BFS、source adapter 行为保持不变。

## 风险

- 主要风险是 hook reset 时机变化，已用 controller 单测与 parity smoke 覆盖；
- 本切片不触碰后端、不触碰 dev server、不改部署端口。
