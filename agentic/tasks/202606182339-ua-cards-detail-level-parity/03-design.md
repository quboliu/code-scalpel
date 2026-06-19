# 设计方案

## 候选方案

### 方案 A：新增独立 detail state

会更像 UA store，但会和 `filters.nodeKinds` 形成双事实源，后续容易冲突。

### 方案 B：detail level 作为 node kind filter preset

新增纯函数负责 preset 与 `nodeKinds` 转换。UI 点击 detail level 时，只更新 `filters.nodeKinds`。现有 filter、可见节点和边逻辑无需改造。

### 方案 C：只改按钮文案为 Fit View

能消除伪文案，但没有补齐 UA detail level 能力。

## 最终方案

采用方案 B，并保留独立 Fit View 按钮。落地时按 UA 原生 `file / class` 思路映射为 Cards 的 `file / symbol` 两档，不保留三档 package，因为 Cards 的 package 详情切片没有 package 节点，三档会制造空图。

## 变更点

- 新增 `cardsDetailLevel.ts`
  - `CardsDetailLevel = file | symbol`
  - `ResolvedCardsDetailLevel = CardsDetailLevel | custom`
  - `nodeKindsForCardsDetailLevel`
  - `resolveCardsDetailLevel`
  - `expandedFileIdsForCardsDetailLevel`
- 更新 `useCardsFilters`
  - 暴露 `detailLevel` 和 `applyDetailLevel`。
- 新增 `CardsDetailLevelToggle`
  - 桌面 Header 和移动 Drawer 复用。
- 更新 `CardsGraphView`
  - 用 `expandedFileIdsForCardsDetailLevel` 计算 package 详情内的有效展开文件集合。
  - Symbol 层级把当前包内 `renderedSymbolCount > 0` 的文件视为有效展开，节点可见性、符号位置和边投影都复用这一集合。
- 更新 `CardsHeader`
  - 删除假的 `Detail: Medium` 按钮。
  - 增加 File / Symbol 两段控制。
  - 保留 Fit View 入口。
- 更新 `CardsMobileControls`
  - 增加 detail level section。
- 更新 locale 中英文文案。
- 新增单元测试覆盖转换函数和组件行为。

## 兼容性

- 不改 `CardsFilterState` 结构。
- 不改后端数据。
- 不改原节点类型 filter，manual filter 仍然存在。
- 非预设组合显示 custom，不强行覆盖。
- 默认 `INITIAL_NODE_KIND_FILTERS.symbol = false`，对齐 UA 文件级默认视图；需要展开代码结构时显式切到 Symbol。

## 回滚方案

回滚本任务 commit 后，Header 恢复旧 `Detail: Medium` 假按钮和原 fit view 行为。

## 验证方案

- 跑 detail level 纯函数测试。
- 跑组件测试。
- 跑 `npx tsc --noEmit`。
- 跑 `npm run lint`。
- 跑 `npm run build`。
- 部署 3000。
- 真实页面验证进入 package 详情后，File / Symbol 切换会改变节点数量与按钮状态，console error 为 0。
