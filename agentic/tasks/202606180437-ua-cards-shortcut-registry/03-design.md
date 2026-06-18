# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 继续维护 hook + locale 两份列表 | 改动最小 | 事实源继续分叉 | 不采用 |
| B | 直接照搬 UA hook 和 help 组件 | 快速接近 UA | 不适配 Cards 的 Escape 优先级和现有 locale 结构 | 不采用 |
| C | 建 Cards shortcut registry，hook/help 共享 | 保留现有行为，同时统一事实源 | 需要调整 hook 和 help props | 采用 |

## 最终方案

新增 `lib/cardsShortcutRegistry.ts`：

- `CARDS_SHORTCUTS`
  - `commandPalette`
  - `search`
  - `help`
  - `escape`
- `formatCardsShortcut(shortcut, platform?)`
- `cardsShortcutMatches(event, shortcut)`
- `isCardsTextEntryTarget(target)`
- `buildCardsHelpShortcuts(locale, platform?)`

改造：

- `useCardsKeyboardShortcuts`
  - 用 registry 匹配 `commandPalette` / `search` / `help` / `escape`。
  - 保留现有 Escape 关闭优先级。
  - 保留输入框内普通快捷键不触发、Escape 可触发。
- `CardsHelpOverlay`
  - 新增 `shortcuts` prop。
  - 渲染 registry 派生的快捷键列表。
- `CardsGraphView`
  - `buildCardsHelpShortcuts(locale)` 后传给 help overlay。

## 兼容性

- 快捷键行为不变。
- Help 文案内容不变，只是来源从静态 locale 列表改为 registry 派生。
- 不影响 Map 视图。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-shortcut-registry ua-cards-dashboard-shell ua-cards-model geojson-api`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 3000
- Puppeteer 验证：
  - `Cmd/Ctrl K` 打开 command palette。
  - `/` 聚焦搜索。
  - `?` 打开 help。
  - Escape 关闭 help。
  - Help 里展示 registry 生成的快捷键。
  - console error 为 0。
