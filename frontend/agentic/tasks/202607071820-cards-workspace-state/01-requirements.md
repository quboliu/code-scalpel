# Cards Workspace State 重构需求

## 背景

评审矩阵把 `store.ts` / 状态真源列为后续事项：当前 Cards 已经有 `CardsDashboardShell`、`useCardsDashboardChrome` 和多组 feature hooks，但 `CardsGraphView` 仍持有一组本地 UI 状态。

## 范围

- 只改正式前端 Cards 模块。
- 不引入 Zustand 或第二套全局 store。
- 不改变导航、搜索、筛选、diff、pathfinder 现有状态 hook 的行为。
- 本切片只收拢 `CardsGraphView` 中尚未归属 feature hook 的 workspace UI 状态。

## 验收

- 新增 `useCardsWorkspaceState` 作为 GraphView 本地 UI 状态的单一入口。
- mobile drawer/tab、focus node、function subtoggle、pending path reveal、runtime issues、container expansion/focus 状态从 GraphView 的裸 `useState` 中迁出。
- GraphView 行为和现有测试保持。
- 补充 hook 单测覆盖 toggle/clear/append 等状态动作。

