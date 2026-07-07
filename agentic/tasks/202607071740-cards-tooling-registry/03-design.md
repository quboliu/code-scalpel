# Cards Tooling Registry 设计

## Theme

新增 `lib/cardsThemeRegistry.ts`：

- 承载主题类型、preset、storage key、默认配置、解析和 resolver。
- `useCardsTheme` 只保留 React state / effect / callbacks。
- `cardsThemeEngine` 改为从纯模块 import 类型。

## Keyboard

扩展 `cardsShortcutRegistry.ts`：

- 增加 `resolveCardsShortcut`，返回匹配到的 `CardsShortcutId`。
- `useCardsKeyboardShortcuts` 改为 switch shortcut id，保留 Escape 的优先关闭逻辑。

## Export

`CardsExportMenu` 内部新增 item 定义表：

- 统一图标、文案、test id、可见性与 handler。
- 保持所有既有按钮 data-testid。

## Diff

`cardsDiffOverlay.ts` 增加 `buildCardsDiffToggleState`：

- 输入 `diffMode`、`changedCount`、`affectedCount`。
- 输出 `hasDiff`、`overlayActive` 与 legend 数值。
- `CardsDiffToggle` 消费这个纯状态。

## 回滚

- 回退新增 registry/helper 和组件调用点即可恢复旧结构，无数据迁移。

