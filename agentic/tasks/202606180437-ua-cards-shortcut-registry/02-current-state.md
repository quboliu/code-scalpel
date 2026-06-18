# 02 现状分析

## UA 参考

UA `useKeyboardShortcuts.ts`：

- 定义 `KeyboardShortcut` interface。
- `useKeyboardShortcuts(shortcuts)` 接收快捷键数组。
- `formatShortcutKey` 根据平台格式化 `⌘` / `Ctrl` 等显示。
- 输入框内默认不触发普通快捷键，Escape 例外。

UA `KeyboardShortcutsHelp.tsx`：

- 接收同一份 `shortcuts`。
- 按 category 分组展示。
- 不另维护一份静态快捷键列表。

## Cards 当前状态

- `useCardsKeyboardShortcuts.ts` 内部直接判断：
  - `Cmd/Ctrl K`
  - `/`
  - `Escape`
  - `?`
- `CardsHelpOverlay.tsx` 展示 `locale.helpPanel.shortcuts`。
- `CardsCommandPaletteAction` 也有 `shortcut?: string` 字段，但它不是共享快捷键事实源。

## 问题

- Hook 和帮助弹窗可能漂移。
- 快捷键格式化没有统一函数。
- 输入框豁免规则只在 hook 内部，不容易单测。
- 后续新增 UA 快捷键或 Mobile / Command registry 时会继续扩散。

## 结论

应新增 `cardsShortcutRegistry` 作为 module seam，让 handler 和 help overlay 都从 registry 读取。暂不把 command actions 也迁入本切片，避免范围扩大。
