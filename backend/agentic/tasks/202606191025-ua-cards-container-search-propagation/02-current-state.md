# 02 现状分析

## 文档信息

- Task ID: 202606191025-ua-cards-container-search-propagation
- 需求标题: Cards container 搜索命中传播
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

- `CardsGraphView` 根据 `visibleGraphSlice.nodes` 调用 `buildSearchHits`。
- `buildCardsLayerContainerSlice` 负责将 package/portal slice 转换为 container 可见 slice。
- container node 目前有 `childCount`，没有 `childNodeIds` 或 `searchHitCount`。

## 2. 当前数据流 / 调用链

```text
query
  -> buildSearchHits(model, q, visibleGraphSlice.nodes, searchMode)
  -> nodes map 设置 isSearchHit/isDimmed
  -> CardsNodes 渲染 search outline
```

## 3. 当前实现机制

- collapsed container 内部 package 不在 `visibleGraphSlice.nodes` 中。
- 因此搜索命中 package 名称时，visible search hits 不包含 hidden child。
- 搜索结果来自全模型，点击 package 会导航到 layer overview；但 package 仍可能被 collapsed container 隐藏。

## 4. 已知问题

- 搜索结果命中隐藏 package 时，画布上没有 container 高亮。
- reveal 到 hidden package 后，`visibleNodeIds` 不包含 selected node，可能清掉 selection。

## 5. 上下游影响

- 上游: container topology 需要暴露 child -> container 映射。
- 下游: node decoration 需要使用 propagated search hit count。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: search hit propagation 和 reveal 展开 container。
- 后续设计重点: 在 `CardsGraphView` 中同时计算 raw layer hits 和 visible hits，并把 raw child hits 折叠到 container。
