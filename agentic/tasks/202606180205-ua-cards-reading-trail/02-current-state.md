# 02 现状分析

## 当前实现

- `CardsGraphView.tsx` 通过 `useCardsNavigation` 得到 `selectedSelection`、`activeLayer`、`activePackage` 和 `revealNode`。
- `CardsSidebar.tsx` 目前只有 `info` 与 `files` 两个 tab。
- `InfoPanel` 展示当前 selection 详情和一跳关系。
- `FilesPanel` 展示全局文件列表。

## 关键行为

- 点击 overview 中的 layer：进入 layer package 视图，`selectedNodeId` 被置空，`activeLayer` 有值。
- 点击 package：进入 package detail 视图，`selectedNodeId` 被置空，`activePackage` 有值。
- 点击 file/symbol：通常会设置 `selectedNodeId`，`selectedSelection` 有值。

## 已知问题

- 第一版只监听 `selectedSelection`，真实验证发现点击 layer/package 后 Trail 为空。根因是 drill-in 行为不是 selection 行为。

## 可复用能力

- `revealNode(nodeId)` 已能定位并选中节点。
- `CardsSelection`、`CardsLayer`、`CardsPackage` 已提供生成轨迹快照所需字段。
- 侧栏 tab 结构适合新增 `trail`。

## 约束

- 不保存完整 selection 对象。
- 不改变导航层级和现有 info/files tab 行为。
