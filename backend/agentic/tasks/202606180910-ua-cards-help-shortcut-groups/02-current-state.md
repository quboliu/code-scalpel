# 现状分析

## UA 原生实现

参考文件：`agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/KeyboardShortcutsHelp.tsx`。

UA 做法：

- 接收 `shortcuts`。
- 按 `shortcut.category` reduce 分组。
- category 名称通过 i18n 翻译。
- 每个快捷键行展示 description 与 `<kbd>`。
- footer 展示关闭提示。

## 本地 Cards 现状

参考文件：

- `CardsHelpOverlay.tsx`
- `cardsShortcutRegistry.ts`
- `locales.ts`
- `cards.module.css`

Cards 已有：

- `CardsHelpShortcut` 已包含 `category` 字段。
- `CardsShortcutCategory = 'general' | 'navigation' | 'tour' | 'view'`。
- HelpOverlay 已展示 workflow、flat shortcuts、features 和 start tour。

缺口：

- flat shortcuts 没有按 category 分组。
- locale 没有 HelpOverlay 专用 category 文案与关闭提示。
- CSS 只有 flat grid，没有 UA 式 category block。
