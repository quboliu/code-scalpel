# 02 现状分析

## 文档信息

- Task ID: 202606190123-ua-cards-symbol-reveal-detail-level
- 需求标题: UA Cards 符号 reveal 自动提升详情层级
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `CardsGraphView`。
- 关键状态: `useCardsNavigation` 管理 active layer/package/selected node。
- 关键过滤: `useCardsFilters` 管理 `filters.nodeKinds` 和 `detailLevel`。
- 关键保护: `CardsGraphView` 在 selected node 不可见时调用 `clearSelection()`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | 组合搜索、侧栏、画布和 reveal 入口 | 是 |
| `cardsDetailLevel.ts` | detail level 与 nodeKinds 映射 | 是 |
| `ua-cards-detail-level.test.tsx` | detail level 单测 | 是 |
| `CardsSearchBar.tsx` | 搜索 UI；通过 `onReveal` 把 result 交给上层 | 否 |
| `useCardsNavigation.ts` | revealSelection / revealNode 负责导航上下文 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击搜索结果 / 文件子节点
  -> CardsGraphView / CardsSidebar onReveal
  -> revealSelection / revealNode
  -> set activePackageId + selectedNodeId
  -> baseNodes 根据 filters.nodeKinds 和 expandedFileIds 计算 hidden
  -> visibleNodeIds 不含 symbol 时 clearSelection()
  -> 右侧 InfoPanel 失去 selection，回到 ProjectOverviewPanel
```

### 2.2 关键调用说明

- `isNodeVisibleInPackageDetail()` 要求 symbol 所在文件在 expanded set 中。
- `isNodeAllowedByFilters()` 还会受 `filters.nodeKinds.symbol` 控制。
- 默认 file detail level 的 `nodeKinds.symbol=false`，因此 symbol 即使文件展开也会被过滤。

## 3. 当前实现机制

### 3.1 功能行为

- 默认 Cards 以 file detail level 浏览，符号不全量显示。
- 用户可以手动切到 symbol detail level。
- 搜索和侧栏 reveal 当前只导航，不自动提升 detail level。

### 3.2 关键逻辑

- `applyDetailLevel('symbol')` 会设置 `{ package: true, file: true, symbol: true }`。
- `expandedFileIdsForCardsDetailLevel('symbol', activePackage, expandedFileIds)` 会自动展开有 rendered symbol 的文件。
- `revealSelection(symbol)` 会设置 active package 和 selected symbol。

### 3.3 已有保护/约束

- `visibleNodeIds` 保护能避免 selection 指向已被 filter 或容器隐藏的节点。
- 搜索 result 已区分 rendered symbol 和聚合 symbol；聚合 symbol 的 selection 会回落到 file selection。

## 4. 已知问题

- 程序化进入 symbol 时没有同步切到 symbol detail level。
- selected symbol 在下一次 render 中被判定不可见并清空。
- live 验证中可复现：搜索 `client`，点击不带“聚合”的 `StructClient`，搜索关闭但右侧仍是项目概览。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards 搜索结果 reveal。
- Cards Sidebar reveal。
- Cards detail level。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 `CardsSelection.kind` 判断用户目标是否为 symbol。

### 6.2 下游影响

- 明确进入 symbol 会切换到 symbol detail level，显示更多 symbol 节点。
- 非 symbol reveal 不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: reveal 与 detail level 没有联动。
- 后续设计重点: 在 reveal 入口建立统一 wrapper，按 selection.kind 自动提升 detail level。
