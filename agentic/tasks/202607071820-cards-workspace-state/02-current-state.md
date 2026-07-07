# Cards Workspace State 现状

## 已有状态 hook

- `useCardsNavigation`：view navigation、selection、history、package/file expansion。
- `useCardsSearch`：query、search mode、search open。
- `useCardsFilters`：filters、detail level、filter panel。
- `useCardsDiffOverlay`：diff source、diff mode、diff overlay。
- `useCardsDashboardChrome`：theme、help、command palette、export menu。
- `useCardsPathFinder` / `useCardsTour` / `useCardsCodeViewer` / `useCardsOnboarding`：对应 feature state。

## 仍在 GraphView 内部的状态

- `mobileTab`
- `mobileDrawerOpen`
- `focusedNodeId`
- `showFunctionsInSymbolView`
- `pendingPathReveal`
- `runtimeIssues`
- `expandedLayerContainerIdsByLayer`
- `pendingContainerFocusId`

## 判断

这些状态属于 GraphView workspace UI coordination，而不是后端事实或跨页面全局状态。当前没有第二个 adapter 需要共享，因此不引入 store；先集中成 hook，保持行为对等。

