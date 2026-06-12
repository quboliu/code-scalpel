# 02 现状分析

## 文档信息

- Task ID: 202606120316-m7-l1-viewport-fit
- 需求标题: 修复 M7 图谱 L1 预计算布局视图视觉适配缺陷
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/V2GraphPage.tsx` | 拉取 graph 与 community layout，判定 `layoutReady`，向视图传入 layout 数据 | 预期不改或少量不改 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/V2GraphView.tsx` | React Flow 主画布，构建 L1/L2/L3 节点和边，触发 `fitView` | 需要改 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/nodes/LayerClusterNode.tsx` | L1/overview 聚合卡片渲染 | 需要改 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/edges/DeterministicEdge.tsx` | L1/L2/L3 deterministic 边渲染 | 可能不改或小改 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/lib/mapEdges.ts` | 语义边样式、路径与权重映射 | 可能不改 |

## 2. 当前数据流 / 调用链

```text
V2GraphPage
  -> api.graph.get(projectId, 800)
  -> api.graph.communities(projectId)
  -> V2GraphView(layoutCommunities, layoutCommunityEdges, graphVersion, layoutVersion)
  -> buildL1Communities / buildPrecomputedCommunityDetail / buildOverview / buildLayerDetail
  -> ReactFlow nodes/edges + fitView
```

## 3. 当前实现机制

- `graph_version == layout_version` 且存在节点 `layoutX/layoutY` 时，`shouldUsePrecomputed` 为真。
- L1 预计算路径调用 `buildL1Communities`，直接使用 `LayoutCommunity.x/y` 作为 React Flow 坐标。
- L1 社区节点固定为 `320x140`，未根据 `node_count` 做面积分级。
- L1 `community_edges` 会生成 `deterministic` 边，线宽为 `Math.log(edge_count + 1)` 的钳制值。
- 预计算和非预计算路径共用 `fitView({ padding: 0.18, maxZoom: 1.4, duration: 320 })`。
- `ReactFlow` 同时设置 `fitView` 与 `fitViewOptions`，并把 `minZoom` 设为 `0.1`、`maxZoom` 设为 `2.5`。

## 4. 已知问题

- L1 未对后端世界坐标做尺度归一；当社区坐标跨度大时，fit 后 zoom 过小，节点和边在首屏接近不可读。
- L1 节点固定尺寸导致小社区和大社区缺少视觉层级，也不能补偿 289 社区场景的信息密度。
- 社区卡片文案仍为 `Layer`，不符合预计算社区语义；卡片没有明确的进入提示。
- 聚合边虽然有 log 线宽实现，但在过小 zoom 下视觉上被压淡，表现为干线缺失。
- L2/L3 也使用通用 fit，未区分预计算 L1、社区详情和临时 ELK 布局的视口策略。

## 5. 上下游影响

- 上游依赖: 后端 layout communities API 的坐标、社区规模与聚合边。
- 下游影响: React Flow 首屏视觉、社区 drill down、容器展开后的阅读体验。
- 不涉及数据库、后端服务、部署脚本或生产配置。

## 6. 诊断假设

1. 如果根因是预计算世界坐标跨度过大，则将 L1 坐标归一到按社区数量估算的画布尺度后，首屏应从散点变成可读地图。
2. 如果根因是节点固定尺寸不适合 289 社区，则按 `node_count` 做 log 面积分级后，大社区应更容易被识别，同时小社区仍能点击。
3. 如果聚合边缺失是视口缩放导致，则修正坐标尺度和最小可读 zoom 后，现有 `community_edges` 应自然可见；必要时提高 L1 边的最小线宽/opacity。
