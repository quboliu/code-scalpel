# 02 现状分析

## 文档信息

- Task ID: 202606191046-ua-cards-container-zoom-auto-expand
- 需求标题: Cards container 缩放自动展开
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

- `CardsGraphCanvas` 接收 React Flow `onMoveStart` 和 `onMove`，并把 viewport 传给 `CardsGraphView`。
- `CardsGraphView.handleViewportMove` 只处理 active package 下的 file zoom auto-expand。
- `toggleLayerContainer` 支持手动展开/收起 container，并在展开时设置 pending focus。

## 2. 当前数据流 / 调用链

```text
ReactFlow onMove
  -> CardsGraphCanvas onViewportMove
  -> CardsGraphView.handleViewportMove
  -> activePackage ? shouldAutoExpandFilesOnZoom : return
```

## 3. 当前实现机制

- layer overview 中缩放不会改变 container expanded set。
- container expanded state 只有一份 `expandedLayerContainerIdsByLayer`，没有区分手动与自动来源。
- `CardsGraphCanvas` 目前没有把 canvas bounds 传给上层，GraphView 无法精确判断 container 是否在视口内。

## 4. 已知问题

- 与 UA 规格不一致：zoom > 1.0 不会自动展开 container。
- 如果直接在 zoom 时写 expanded set，可能误收起手动展开项或反复重开用户刚手动收起的 container。

## 5. 上下游影响

- 上游: React Flow viewport + canvas bounds。
- 下游: container slice 依据 expanded set 展开 children。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: container viewport 几何判断、auto/manual expanded 来源区分、hysteresis。
- 后续设计重点: 抽纯几何 helper，GraphView 管理 auto-expanded 和 manual-collapsed refs。
