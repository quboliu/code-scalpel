# Cards Workspace State 设计

## 方案

新增 `components/hooks/useCardsWorkspaceState.ts`：

- 返回 GraphView workspace UI state。
- 提供稳定 action：
  - `toggleFocusedNode`
  - `clearFocusedNode`
  - `toggleFunctionsInSymbolView`
  - `clearPendingPathReveal`
  - `appendRuntimeIssues`
  - `clearPendingContainerFocus`
- 对需要复杂更新的 container expansion 保留 setter，避免重写 auto/manual 逻辑。

## 不做

- 不把 navigation/search/filter/diff 状态再包一层。
- 不引入 Zustand。
- 不改 CardsDashboardShell props。

## 回滚

- 回退新增 hook，并把 GraphView 中的裸 `useState` 还原即可。

