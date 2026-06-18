# 03 方案设计

## 候选方案

### 方案 A：仅把 `useMemo` 移到自定义 hook

- 优点：改动小。
- 缺点：仍然把 action 定义和运行环境混在 hook 里，测试价值有限。

### 方案 B：新增 `cardsCommandRegistry.tsx`

- 定义 `CardsCommandActionId`、`CardsCommandActionContext` 和 `buildCardsCommandActions(context)`。
- registry 负责 action 顺序、分组、本地化、图标、keyword、shortcut 和 active 状态。
- `CardsGraphView` 只创建 context 并调用 builder。

### 方案 C：把命令面板、状态和 action 全部做成 feature provider

- 优点：最彻底。
- 缺点：当前命令状态仍依赖多个 Cards 视图 hook，一次性 provider 化会扩大切片。

## 最终方案

采用方案 B。它能集中命令 action 的知识，同时不改变现有 UI 和状态结构，是当前阶段合适的 deep Module：小 Interface，背后隐藏排序、本地化、shortcut 和图标细节。

## 模块边界

- `CardsCommandPalette.tsx`
  - 保留 UI 与列表交互。
  - 导出 action type，或迁移到 registry 后由组件 import type。
- `cardsCommandRegistry.tsx`
  - 新增 command action builder。
  - 读取 `cardsShortcutRegistry` 来生成 Search/Help shortcut。
  - 接收所有 `run` 回调，不拥有状态。
- `CardsGraphView.tsx`
  - 移除 action 数组内联构建。
  - 只负责把回调和状态传给 `buildCardsCommandActions`。

## 实施切片

1. 新增 registry/builder 和类型。
2. 改 `CardsGraphView` 使用 builder，清理不再需要的图标 import。
3. 增加 `ua-cards-command-registry.test.tsx`。
4. 更新 UA parity matrix。
5. 测试、构建、部署 3000、真实浏览器验证。

## 兼容性

- 不改变 action id。
- 不改变 action 顺序。
- 不改变命令面板 DOM test id。
- 不改变快捷键逻辑。

## 回滚方案

如出现问题，可把 `CardsGraphView` 恢复为上一提交的内联 `useMemo`，删除 `cardsCommandRegistry.tsx` 和测试。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-command-registry ua-cards-shortcut-registry ua-cards-dashboard-shell`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 frontend 到 3000
- `frontend-verify`：
  - `Ctrl + K` 打开命令面板。
  - 命令面板包含既有 action。
  - Search/Help shortcut 展示仍正确。
  - 执行语言或主题命令能反映 UI 状态。
  - console error 为 0。
