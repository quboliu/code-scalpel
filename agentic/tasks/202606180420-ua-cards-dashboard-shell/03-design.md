# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 直接引入 Zustand 全局 store | 与 UA `store.ts` 形态更像 | 当前状态已有局部 hooks，一次迁移风险高；只有一个 adapter，seam 假想化 | 不采用 |
| B | 只抽一层 Shell，状态仍散在主文件 | 改动小 | Shell 容易变成浅模块，只移动 JSX 不提升 locality | 不采用 |
| C | 抽 `CardsDashboardShell` + `useCardsDashboardChrome` | Shell 承担结构 seam，chrome hook 集中全局 UI 状态；风险可控 | 仍未完成全局 store | 采用 |

## 最终方案

新增两个 module：

1. `CardsDashboardShell`
   - Interface：`theme`、`header`、`search`、`warning`、`canvas`、`sidebar`、`dock`、`modal`、`overlay`、`commandPalette`。
   - Implementation：固定 UA 工作台结构、主题 data attribute、主区布局、overlay 顺序。
   - Leverage：后续移动端 shell、全屏 shell、轻量嵌入 shell 可以从同一 slot interface 演进。

2. `useCardsDashboardChrome`
   - Interface：返回 `theme/setTheme`、`helpOpen/openHelp/closeHelp`、`commandPaletteOpen/openCommandPalette/closeCommandPalette`、`exportMenuOpen/setExportMenuOpen`。
   - Implementation：复用 `useCardsTheme`，内部管理 help/command/export 状态。
   - Leverage：减少 `CardsGraphView` 里分散的 chrome `useState`，后续 ThemePicker/Keyboard/Export 扩展只改该 hook。

保留在 `CardsGraphView`：

- graph slice 和 visible graph 派生。
- navigation/search/filter/path/code/persona/tour/trail 等功能 hooks。
- command actions 构建，因为它需要 locale、selection、theme、handlers 等多方上下文。后续可单独抽 `useCardsCommandActions`。

## 变更点

- 新增 `components/CardsDashboardShell.tsx`。
- 新增 `components/hooks/useCardsDashboardChrome.ts`。
- `CardsGraphView.tsx` 改用 shell slots 和 chrome hook。
- 新增针对 shell/chrome hook 的轻量测试。
- 更新 UA parity matrix。

## 兼容性

- 不改变 URL。
- 不改变 CSS class 命名和现有布局。
- 不改变 Cards graph model。
- 不改变 Map 视图。

## 回滚

- 回滚本切片 commit 即可恢复旧编排。
- 因为不改数据 contract，也不需要数据库或后端回滚。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-dashboard-shell ua-cards-layer-legend ua-cards-model geojson-api`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 frontend 到 3000
- Puppeteer 验证：
  - Cards 打开，React Flow 节点、search、header、sidebar 存在。
  - command palette 可打开。
  - help overlay 可打开。
  - export menu 可打开。
  - theme 可切换。
  - path finder 和 code viewer 可打开。
  - 切回 map 视图成功。
  - console error 为 0。
