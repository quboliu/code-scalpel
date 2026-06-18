# 设计方案

## 最终方案

### 1. 增加移动端检测

新增 `useCardsIsMobile`，使用 `window.matchMedia('(max-width: 767px)')`，默认 SSR 返回 false。

### 2. 提取移动端 Shell

新增 `CardsMobileDashboardShell`：

- 复用现有 theme CSS variables。
- 顶部栏：菜单按钮、项目名、搜索开关。
- 搜索区域：展开时复用 `CardsSearchBar`。
- 主体区域：graph / info / files 三个 pane 绝对定位并保持挂载。
- 底部导航：Graph / Info / Files。
- 抽屉：承载常用控制入口，第一版复用桌面 header 节点放进抽屉，确保能力不丢失。

### 3. 让 Sidebar 支持外部控制

扩展 `CardsSidebar`：

- 导出 `CardsSidebarTab = 'info' | 'files' | 'trail'`。
- 增加可选 `activeTab` / `onActiveTabChange` / `showTabs`。
- 桌面保持原有内部 state 和 tab UI。
- 移动端由底部导航控制，`showTabs=false` 避免嵌套 tab。

### 4. 在 GraphView 中接入移动端

- 构造 `header`、`search`、`canvas`、`sidebar` 等节点时保持现有逻辑。
- `CardsDashboardShell` 内部根据 `useCardsIsMobile` 切换桌面和移动端 shell。
- 当 `selectedNodeId` 变化且在移动端时，切到 `info`。

## 兼容性

- 桌面分支不改变 DOM 结构和交互。
- 移动端使用同一份 canvas、sidebar、search、modal、overlay 和 command palette 数据。
- 非当前 pane 保持挂载，避免 ReactFlow 状态丢失。

## 验证方案

- `npm run lint`
- `npx tsc --noEmit`
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`
- `npm run build`
- 部署到 3000。
- `frontend-verify` 使用移动端 viewport 打开 Cards 视图，验证底部 Tab、菜单抽屉、文件 pane 和 console error。
