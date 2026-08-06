# 02 现状分析

## UA 原生实现

- `understand-anything-plugin/packages/dashboard/src/App.tsx` 用 `useMemo<KeyboardShortcut[]>` 定义统一快捷键。
- `useKeyboardShortcuts.ts` 负责全局监听：
  - 输入框中只允许 `Escape` 生效。
  - 匹配 `key`、`ctrlKey`、`shiftKey`、`altKey`、`metaKey`。
  - `Escape` 按优先级关闭 path/filter/export/code/selection/layer-detail/tour/help。
- UA 快捷键包括：
  - `Shift + ?`
  - `Escape`
  - `/`
  - `ArrowRight`
  - `ArrowLeft`
  - `d`
  - `f`
  - `e`
  - `p`

## Cards 当前实现

- `cardsShortcutRegistry.ts` 当前只有 `escape`、`commandPalette`、`search`、`help`。
- `useCardsKeyboardShortcuts.ts` 当前支持：
  - `Cmd/Ctrl + K`
  - `/`
  - `Escape`
  - `?`
- 当前 `cardsShortcutMatches` 不显式匹配 `shiftKey`，所以不能准确表达 `Shift + ?` 与普通字母快捷键的关系。
- 当前 `Escape` 在没有选中节点时不会调用 `goBack`，因此在 package/layer 层不能用键盘返回上层。
- command registry 中 filter/path/export 已有动作，但没有绑定真实快捷键。

## 影响范围

- `cardsShortcutRegistry.ts`
- `useCardsKeyboardShortcuts.ts`
- `CardsGraphView.tsx`
- `cardsCommandRegistry.tsx`
- `locales.ts`
- 相关单测和任务文档。
