# 03 方案设计

## 文档信息

- Task ID: 202606190930-ua-cards-container-foundation
- 需求标题: Cards 视图 UA ContainerNode 对标基础模型
- 日期: 2026-06-19
- 负责人: Codex

## 候选方案

### 方案 A: 直接复制 UA `containers.ts`

优点:

- 行为最接近 UA。

缺点:

- UA 依赖 `GraphNode` / `GraphEdge` 类型和 Louvain util。
- 本地 Cards 不应该直接依赖 UA repo 或 UA core types。

### 方案 B: 为 Cards 实现等价纯函数

优点:

- 类型贴合本地域模型。
- 后续可用于 layer/package/detail 多种接入点。
- 可用测试锁定行为。

缺点:

- 需要自己实现轻量 community fallback。

## 最终方案

采用方案 B。

新增 `cardsContainers.ts`，导出：

- `deriveCardsContainers(nodes, edges, options?)`
- `aggregateCardsContainerEdges(edges, nodeToContainer)`

`deriveCardsContainers` 行为：

1. 按路径目录部分计算 common prefix。
2. 用 common prefix 后第一段路径生成 folder groups。
3. 当 bucket 太少或单桶过度集中时，fallback 到 community。
4. community fallback 使用轻量连通分量算法作为第一版，不引入复杂依赖。
5. 单节点 container 在节点数达到阈值后压平到 `ungrouped`。

`aggregateCardsContainerEdges` 行为：

1. 按 `nodeToContainer` 查端点归属。
2. 同容器边进入 `intraContainer`。
3. 跨容器边按 directed source/target container 聚合。
4. 聚合结果保留 `count` 和 `edgeTypes`。

## 兼容性

- 本轮不接 UI，不改变现有运行时行为。
- 类型完全在 Cards 模块内，不依赖 UA repo。
- 后续 UI 接入可复用同一纯函数。

## 验证方案

- 新增 `ua-cards-containers.test.ts`，覆盖 folder strategy、LCP、root bucket、single-child suppression、community fallback、edge aggregation。
- 跑 targeted tests。
- 跑 `npm run build`，确认新增类型不影响前端构建。

## 回滚

- revert 本任务 commit。
