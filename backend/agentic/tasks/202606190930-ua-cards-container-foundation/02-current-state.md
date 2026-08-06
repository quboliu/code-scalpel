# 02 现状分析

## 文档信息

- Task ID: 202606190930-ua-cards-container-foundation
- 需求标题: Cards 视图 UA ContainerNode 对标基础模型
- 日期: 2026-06-19
- 负责人: Codex

## UA 当前实现

UA 的 container 能力由以下模块组成：

- `utils/containers.ts`
  - `deriveContainers(nodes, edges)`。
  - 优先按路径目录分组。
  - 如果分组过少或过度集中，则 fallback 到 Louvain community。
  - 单节点容器在大图中会被压平为 `ungrouped`。

- `utils/edgeAggregation.ts`
  - `aggregateContainerEdges(edges, nodeToContainer)`。
  - 容器内部边保留为 `intraContainer`。
  - 容器间边按 directed pair 聚合成 `interContainerAggregated`。

- `components/GraphView.tsx`
  - Stage 1: 渲染 container nodes、ungrouped nodes、portal nodes 和聚合边。
  - Stage 2: 展开 container 后，异步计算子节点布局并缓存。

## 本地 Cards 当前实现

Cards 当前 structural graph 已有：

- overview: layer cards。
- layer overview: package cards + 本轮已新增 layer portal。
- package detail: file cards + symbol cards + package portal。

当前没有通用 container 模型：

- 没有 `container` node kind。
- 没有 `deriveContainers` 等价函数。
- 没有容器边聚合纯函数。
- package detail 的 file/symbol 展开是固定业务逻辑，不等价 UA 的 folder/community container。

## 差距

- UA 的容器能力是“先聚合再展开”，本地当前是“按固定层级直接铺开”。
- UA 的容器算法有测试保护，本地缺少可复用纯函数。
- 本地如果直接在 UI 里写容器逻辑，会把路径规则、边聚合、展开状态和 layout 强耦合。

## 下游影响

建立纯模型后，后续可选择：

- 在 layer overview group packages。
- 在 package detail group files。
- 或新增 UA-native structural 子模式。

本轮只提供基础模型，不影响现有 UI。
