# 02 现状分析

## 当前实现位置

- `CardsGraphView.tsx`
  - 直接 import 多个 lucide 图标。
  - 在 `commandActions = useMemo<CardsCommandPaletteAction[]>(...)` 内联构建所有命令。
  - 同时承担画布数据装饰、搜索、路径、布局、侧栏、弹层装配和命令 action 定义。
- `CardsCommandPalette.tsx`
  - 定义 `CardsCommandPaletteAction` interface。
  - 负责 query 过滤、键盘上下移动、Enter 执行、Escape 关闭和渲染。
- `cardsShortcutRegistry.ts`
  - 已提供 shortcut 格式化和匹配，Search/Help 命令已经手动读取这里的 shortcut。

## 关键路径

1. 用户点击 header 命令按钮或按 `Ctrl/Cmd + K`。
2. `useCardsKeyboardShortcuts` 打开 `commandPaletteOpen`。
3. `CardsGraphView` 把内联 `commandActions` 传给 `CardsCommandPalette`。
4. `CardsCommandPalette` 过滤并执行 action.run。

## 已知问题

- action 定义没有独立 Module，`CardsGraphView` 的 Interface 越来越大，Implementation 也继续膨胀。
- action id/order/group/keyword/shortcut 没有单独测试，只能通过页面冒烟间接发现问题。
- 后续补 UA 全量功能时，所有新 action 都会继续改同一大文件，locality 差。

## UA 对照

Understand Anything 没有独立 Command Palette 文件，但它把快捷键数组作为一等数据传给 hook 和帮助弹窗。本项目已经引入命令面板，因此应采用同样思路：命令 action 也应作为一等数据，由 registry/builder 输出给 UI。

## 上下游影响

- 上游：`CardsGraphView` 提供动作回调和当前状态。
- 下游：`CardsCommandPalette` 只消费 action 数组，不需要知道 action 的构建来源。
- 测试：可新增纯 builder 测试，避免每次都通过完整页面验证 action 列表。
