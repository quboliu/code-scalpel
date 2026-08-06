# 方案设计

## 候选方案

### 方案一：直接照搬 UA ThemeProvider 并写 documentElement

优点是最接近 UA。缺点是 Code Scalpel 不是独立 UA dashboard，Cards 只是一个视图；全局写 documentElement 可能影响主站、登录页、其他工作台页面。

### 方案二：保留现有 hook，新增 scoped theme engine

优点是对宿主应用隔离，代码结构接近 UA 的 theme-engine，并让后续 UA 组件可以直接使用 `--color-*` 等变量。缺点是和 UA 的全局应用方式不是完全一样。

### 方案三：只在 CSS 中手写别名

优点是改动小。缺点是缺少 accent 派生逻辑，后续维护会继续分散。

## 最终方案

采用方案二。

新增 `cardsThemeEngine.ts`：

- `hexToRgb`
- `deriveCardsThemeVariablesFromAccent`
- `buildCardsThemeVariables`

输出变量包括：

- UA 原生基础变量：`--color-root`、`--color-surface`、`--color-elevated`、`--color-panel`
- UA 原生文字变量：`--color-text-primary`、`--color-text-secondary`、`--color-text-muted`
- UA 原生 accent：`--color-accent`、`--color-accent-dim`、`--color-accent-bright`
- UA 派生变量：`--color-border-subtle`、`--color-border-medium`、`--glass-bg`、`--glass-bg-heavy`、`--glass-border`、`--glass-border-heavy`、`--scrollbar-thumb`、`--scrollbar-thumb-hover`、`--glow-accent`、`--glow-accent-strong`、`--glow-accent-pulse`、`--color-edge`、`--color-edge-dim`、`--color-edge-dot`、`--color-accent-overlay-bg`、`--color-accent-overlay-border`、`--kbd-bg`
- UA node type 色：`--color-node-file` 等。
- 现有 Cards 别名：`--ua-root`、`--ua-accent`、`--ua-heading-font` 等。

`CardsDashboardShell` 改为调用 `buildCardsThemeVariables()`，不再内联手写变量。

## 兼容性

- `data-theme` 仍保留 `dark/light/contrast`，避免破坏现有 CSS override。
- 新增变量只扩展，不移除旧变量。
- `headingFontValue` 从 shell 移到 theme engine，保持输出一致。

## 验证方案

- 新增 theme engine 单测。
- 更新 shell 测试检查 `--color-root`、`--glass-bg`、`--ua-root`。
- 跑相关测试、`tsc`、lint、build。
- 部署后用真实浏览器检查 Cards root style 变量和主题菜单。
