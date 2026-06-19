# 02 现状分析

## 文档信息

- Task ID: 202606190907-ua-cards-layer-portal-parity
- 需求标题: Cards 视图补齐 UA layer portal 跨层入口语义
- 日期: 2026-06-19
- 负责人: Codex

## 当前 UA 原生实现

UA dashboard 的 `GraphView.tsx` 在 layer detail 中引入三类特殊节点：

- `ContainerNode`: 层内文件/社区聚合容器，支持展开与搜索命中统计。
- `PortalNode`: 表示当前 layer 与其他 layer 的跨层连接入口，点击后 `drillIntoLayer(targetLayerId)`。
- `CustomNode`: 普通图节点。

其中 `PortalNode.tsx` 的数据包含 `targetLayerId`、`targetLayerName`、`connectionCount` 和 `onNavigate`。视觉上是一个虚线边框卡片，内部展示目标 layer 名称、连接数和箭头。

## 当前本地实现

本地 Cards structural 视图当前层级为：

- overview: layer card。
- layer overview: package card。
- package detail: file card + symbol card + package portal fallback。

现有 `cardsModel.ts` 已经在 `buildPackageDetailSlice` 中为 package detail 生成跨 package portal，避免包内关系连到不可见外部包时丢失端点。但在 layer overview 里，只聚合当前 layer 内部 package 之间的关系：

- `aggregatePackageEdges(relations, parsed, packageIds)` 使用 `packageFilter` 限制 source/target package 都在当前 layer 内。
- 跨 layer 的 package 关系只会在 overview 的 `aggregateLayerEdges` 中出现。
- 用户进入某个 layer 后，看不到 UA 原生的“外部 layer portal”。

## 调用链

1. `CardsGraphPage` 获取 GeoJSON。
2. `buildUaCardsModel(data)` 派生 `CardsGraphModel`。
3. `packageOverviewByLayer` 保存每个 layer 的 package overview slice。
4. `useCardsNavigation` 根据 `activeLayerId` 选择 `model.packageOverviewByLayer.get(activeLayerId)`。
5. `CardsGraphCanvas` 使用 `cardsNodeTypes` 渲染节点。
6. `onNodeClick` 根据 `model.nodeToSelection` 判断 layer/package/file/symbol 语义。

## 已知问题

- `CardsNodeKind` 只有 `package | file | symbol`，没有 portal。
- `CardsNodes.tsx` 只有 `package-card | file-card | symbol-card`。
- `onNodeClick` 对没有 selection 的普通节点只会切换 selectedNodeId，不能执行 portal navigation。
- 当前 layer overview 没有跨层连接入口，和 UA 原生 portal 行为不一致。

## 上下游影响

- 上游: `relations` 和 `layerByPackage` 已足够计算跨层 portal，无需后端改动。
- 下游: `CardsGraphCanvas`、搜索、筛选、选中高亮、导航历史要继续稳定。
- 旁路: Knowledge view、Domain view 不读取 `packageOverviewByLayer` 的 portal 节点，不应受影响。
