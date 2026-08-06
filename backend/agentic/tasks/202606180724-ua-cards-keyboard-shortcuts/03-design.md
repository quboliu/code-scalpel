# 03 方案设计

## 最终方案

扩展现有 Cards 快捷键体系，而不是再引入第二套监听器。

### 注册表

- `CardsShortcutId` 增加：
  - `tourNext`
  - `tourPrevious`
  - `toggleDiff`
  - `toggleFilter`
  - `toggleExport`
  - `openPathFinder`
- `CardsShortcutCategory` 增加 `tour`、`view`。
- `CardsShortcutDefinition` 增加 `shiftKey?: boolean`。
- `cardsShortcutMatches` 对 `shiftKey` 做显式匹配，对齐 UA 的真实键盘处理。

### Hook

`useCardsKeyboardShortcuts` 增加动作入参：

- `goBack`
- `canGoBack`
- `tourActive`
- `onTourPrevious`
- `onTourNext`
- `toggleDiffMode`
- `toggleFilterPanel`
- `toggleExportMenu`
- `openPathFinder`

`Escape` 优先级：

1. command palette
2. help
3. filter
4. path finder
5. expanded code viewer
6. docked code viewer
7. selected node
8. package/layer drill-in back
9. close search

### UI/命令面板

- command palette 中为 filter/path/export 增加快捷键展示。
- help 面板从统一注册表读取，自动显示新增快捷键。
- locale 增加新增快捷键说明。

## 兼容性

- 文本输入目标中，除 `Escape` 外不触发全局快捷键。
- `Cmd/Ctrl + K` 保持不变。
- 当前 header 按钮和 command palette 动作不变，只增加键盘入口。

## 验证方案

- 单测：shortcut 匹配、shift 匹配、文本输入保护、help shortcut 格式。
- 构建：`NEXT_TELEMETRY_DISABLED=1 npm run build`。
- 部署：重建 frontend 并部署到 `3000`。
- 浏览器冒烟：真实页面验证 `f/p/Escape/Escape drill-back`。
