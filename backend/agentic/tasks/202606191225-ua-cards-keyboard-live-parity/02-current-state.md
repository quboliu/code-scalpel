# 02 现状分析

## 1. 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts.ts`
  - 集中处理 Cards 全局键盘事件。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsShortcutRegistry.ts`
  - 定义快捷键注册表、匹配逻辑和帮助面板展示数据。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsDashboardChrome.ts`
  - 管理帮助层、命令面板、导出菜单等 chrome 状态。
- `scripts/verify-ua-cards-parity.cjs`
  - 当前 Cards 真实部署冒烟脚本。

## 2. 关键路径

1. `CardsGraphView` 从 `useCardsDashboardChrome` 取得 `helpOpen`、`openHelp`、`closeHelp`。
2. `CardsGraphView` 把状态和回调传给 `useCardsKeyboardShortcuts`。
3. `useCardsKeyboardShortcuts` 在 document capture 阶段监听 `keydown`。
4. 命中快捷键后调用对应回调。

## 3. 已知行为

- `/` 已调用 `openSearchInput`，会在下一帧聚焦 `data-testid="ua-cards-search-input"`。
- `f` 已调用 `toggleFilterPanel`。
- `e` 已调用 `toggleExportMenu`。
- `p` 已调用封装后的 `togglePathFinder`。
- `Escape` 已按优先级关闭命令面板、帮助层、筛选、路径查找、导出、代码查看器、选中态和上层导航。
- `?` 当前只调用 `openHelp()`，不会在帮助层已打开时关闭。

## 4. 当前验证缺口

- 单测覆盖快捷键匹配函数，但未覆盖真实页面里的全局快捷键副作用。
- live smoke 覆盖了按钮点击路径，没有覆盖键盘路径。
- 帮助快捷键 toggle 与 UA 原生行为不一致。

## 5. 上下游影响

- 上游: UA 对标范围和 Cards dashboard shell 状态管理。
- 下游: 用户实际键盘体验、部署冒烟门禁、后续重构回归检测。

## 6. 结论

当前实现已经具备大部分快捷键能力，本次应做精确改动：补齐 `?` toggle 行为，并把快捷键路径纳入 live smoke。
