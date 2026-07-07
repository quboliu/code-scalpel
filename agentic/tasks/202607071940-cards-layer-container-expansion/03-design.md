# Cards Layer Container Expansion 设计

## 方案

新增 `components/hooks/useCardsLayerContainerExpansion.ts`：

- 输入：`activeLayerId`、`activePackageId`、`CardsGraphModel`。
- 输出：
  - `activeExpandedLayerContainerIds`
  - `pendingContainerFocusId`
  - `toggleLayerContainer`
  - `expandLayerContainerForSelection`
  - `expandLayerContainersInViewport`
  - `clearPendingContainerFocus`
- 内部保留 auto/manual container set refs 和 container zoom timeout。

## GraphView 接入

- GraphView 仍负责调用 `buildCardsLayerContainerSlice`，因为它已经有当前 graph slice。
- GraphView 只把 hook 返回的 `activeExpandedLayerContainerIds` 与 `toggleLayerContainer` 传入 slice builder。
- `handleViewportMove` 把 viewport、bounds、当前 visible nodes 交给 hook。

## 不做

- 不改变 container layout。
- 不把 package detail 文件 zoom 展开逻辑并入本 hook；那属于 package detail，而不是 layer container。
- 不引入全局 store。

## 回滚

回退新增 hook、测试和 GraphView 接入即可恢复上一轮 workspace state 方案；无数据迁移。
