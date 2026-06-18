# 02 现状分析

## 文档信息

- Task ID: 202606180118-ua-cards-theme-menu
- 需求标题: Cards 主题菜单与持久化
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

- Header 主题按钮：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
- 主题 toggle：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- CSS 变量：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`
- 文案：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`

## 2. 当前调用链

1. `CardsGraphView` 定义 `toggleTheme`。
2. `CardsHeader` 的月亮按钮调用 `onToggleTheme`。
3. `toggleTheme` 执行 `document.documentElement.classList.toggle('ua-cards-alt-theme')`。

## 3. 当前问题

- `ua-cards-alt-theme` 没有任何 CSS 规则使用，按钮实际无效。
- 没有当前主题状态，用户不知道现在处于哪个主题。
- 没有持久化，刷新后也无法保持选择。
- Header 只有一个 icon，不能展示多个主题选项。

## 4. 上下游影响

- 上游：Cards root 已集中定义 CSS 变量，适合用主题覆写变量。
- 下游：只影响 Cards DOM，不影响 Map。

## 5. 已知约束

- 本轮需避免大面积改色造成可读性回归。
- 真实验证需要读取 DOM 的 `data-theme`，并截图确认没有明显错位。
