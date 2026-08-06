# 现状分析

## UA 源码

关键文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/themes/ThemeContext.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/themes/presets.ts`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/themes/theme-engine.ts`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/ThemePicker.tsx`

UA 行为：

- `ThemeProvider` 管理 theme config。
- `applyTheme(config)` 写入 `document.documentElement.style`。
- preset 提供基础色和节点色。
- accent 派生 border、glass、scrollbar、glow、edge、overlay、kbd 变量。
- `data-theme` 只区分 dark/light。

## 当前 Cards 实现

关键文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsThemeMenu.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDashboardShell.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

当前行为：

- 已有 preset、accent、heading font、localStorage。
- Cards shell 通过 inline style 写 `--ua-root`、`--ua-accent` 等变量。
- CSS 大量使用 `--ua-*`。
- 已有额外 `high-contrast` preset。

## 差距

- 缺少 UA 原生 `--color-*` 变量输出。
- 缺少 glass/glow/edge/kbd 等派生变量。
- 缺少 node type 颜色变量输出。
- theme 逻辑散在 `useCardsTheme` 和 `CardsDashboardShell` 中，没有类似 UA `theme-engine.ts` 的独立纯函数。

## 结论

应新增 Cards scoped theme engine，专门负责从 preset/accent/config 生成完整 CSS variable map。Shell 只负责把变量挂到 Cards root。这样既对齐 UA theme engine，又不污染整个宿主应用。
