# 02 现状分析

## 文档信息

- Task ID: 202606191011-ua-cards-container-focus-fit
- 需求标题: Cards container 展开后视口聚焦
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

- `CardsGraphView` 管理 container expanded state。
- `CardsGraphCanvas` 内已有 `AutoFitOnModel`、`SelectedNodeFitView`、`TourHighlightedFitView`。
- container toggle 当前只改变 expanded set，不触发 viewport 定位。

## 2. 当前数据流 / 调用链

```text
ContainerCard click
  -> node.data.onToggleContainer(containerId)
  -> CardsGraphView.toggleLayerContainer
  -> expandedLayerContainerIdsByLayer 更新
  -> buildCardsLayerContainerSlice 输出 expanded container + child nodes
  -> CardsGraphCanvas 渲染 React Flow
```

## 3. 当前实现机制

- Auto fit 只在 sliceKey/nodeCount 变化时执行。
- selected node fit 只对 selection 生效。
- tour fit 只对导览节点生效。
- container 展开后没有单独定位动作。

## 4. 已知问题

- 大图中展开 container 后，用户可能需要手动 pan/zoom 才能看清内部节点。
- 已经实现 parent/extent，但尚未利用展开事件做视口聚焦。

## 5. 上下游影响

- 上游: container toggle 需要标记 pending focus。
- 下游: Canvas 需要在 node ready 后 setCenter/fit。

## 6. 现状结论

- 当前方案是否满足需求: 不满足 UA pending focus 行为。
- 主要缺口: pending focus state 和 Canvas fit component。
- 后续设计重点: 用局部状态和 React Flow `getNode/setCenter` 实现，不引入 store。
