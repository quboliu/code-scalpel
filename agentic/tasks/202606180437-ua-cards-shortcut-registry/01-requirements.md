# 01 需求分析

## 背景

Understand Anything 原生用 `KeyboardShortcut[]` 作为快捷键事实源，`useKeyboardShortcuts` 和 `KeyboardShortcutsHelp` 共享同一组定义。Cards 当前的快捷键逻辑在 `useCardsKeyboardShortcuts.ts` 中手写，帮助弹窗的快捷键文案则写在 locale 的 `helpPanel.shortcuts`，两者是两份事实。

## 目标

- 新增 Cards shortcut registry，统一描述快捷键 id、按键、分类和本地化说明。
- `useCardsKeyboardShortcuts` 从 registry 匹配快捷键，而不是散落手写判断。
- `CardsHelpOverlay` 从 registry 派生帮助列表，而不是读静态 `helpPanel.shortcuts`。
- 保持现有快捷键行为不变：
  - `Cmd/Ctrl K` 打开命令面板。
  - `/` 聚焦搜索。
  - `?` 打开帮助。
  - `Escape` 按当前优先级关闭 command/help/filter/path/code/search 或清除选中。

## 非目标

- 不新增新的快捷键。
- 不改变 command palette 的 action 行为。
- 不引入全局 Zustand store。
- 不改变 Cards 图谱数据、布局或关系事实源。

## 用户故事

1. 作为用户，我希望帮助弹窗展示的快捷键和真实可用快捷键一致。
2. 作为开发者，我希望新增或修改快捷键时只改一个 registry，而不是同时改 hook 和 locale 文案。
3. 作为维护者，我希望快捷键匹配规则可测试，避免输入框内误触发。

## 验收

- `Cmd/Ctrl K`、`/`、`?`、`Escape` 行为保持可用。
- Help Overlay 的快捷键列表由 registry 派生。
- 单测覆盖快捷键格式化、匹配、帮助列表和输入框豁免。
- 真实浏览器验证 command/search/help/Escape 行为，console error 为 0。
