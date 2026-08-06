# Cards Tooling Registry 交付

## 变更

- 新增 `cardsThemeRegistry`，主题类型、preset、storage key、默认配置和 storage 解析迁出 React hook。
- `useCardsTheme` 只保留 state/effect/callback；`cardsThemeEngine` 不再从组件 hook import 类型。
- `cardsShortcutRegistry` 新增 `resolveCardsShortcut`，`useCardsKeyboardShortcuts` 改成按 shortcut id 调度。
- `CardsExportMenu` 改用 export item 定义表渲染，保持所有 `data-testid` 不变。
- `cardsDiffOverlay` 新增 `buildCardsDiffToggleState`，`CardsDiffToggle` 消费纯状态。
- 补充 theme registry、shortcut resolver、diff toggle state 测试。

## 回滚

- 回退 `cardsThemeRegistry.ts`、shortcut resolver、export item 定义、diff toggle state helper 及测试即可；无后端和数据迁移。

