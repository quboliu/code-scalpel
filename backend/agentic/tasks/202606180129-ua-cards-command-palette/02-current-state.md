# 02 现状分析

## 当前实现位置

- Cards 主入口：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- Header：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
- 快捷键：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts.ts`
- 搜索：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSearchBar.tsx`
- 导出菜单：`CardsExportMenu.tsx`
- 主题菜单：`CardsThemeMenu.tsx`
- 帮助面板：`CardsHelpOverlay.tsx`
- 文案：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- 样式：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

## 关键路径

`CardsGraphView` 聚合导航、搜索、筛选、路径、代码查看、帮助和主题状态，再把动作下发给 Header、Canvas、Sidebar 和各 overlay。当前 `useCardsKeyboardShortcuts` 统一处理全局 `Esc` 和 `?`。

## 已知问题

- 常用动作分散在 Header 按钮中，缺少 UA 类应用常见的统一 command palette。
- Header 中某些入口语义不够强，如 “差异” 当前实际是清除选中，但本轮不改变其既有行为，只在命令面板中提供更清晰动作。
- 快捷键文档和实际快捷键少，不能覆盖搜索、命令等高频动作。

## 上下游影响

- 面板只消费已有前端动作，不新增后端依赖。
- 语言和主题继续复用已有 `onLocaleChange`、`useCardsTheme`。
- 导出菜单仍保持原入口；命令面板先提供导出菜单打开入口，不复制导出实现。
