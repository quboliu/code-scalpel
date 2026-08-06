# 01 需求分析

## 背景

Cards 视图的 PathFinder 已有可用弹窗，但最短路径算法、路径节点选项文案仍放在 `cardsVisibleGraph` 这个大工具模块里。随着 UA 对标继续推进，PathFinder 后续还需要接更完整的 RelationshipPath/RoadSegment 事实源和路径说明，因此应先建立专用 Module。

## 目标

- 新增 `cardsPathFinder` 专用 Module，承载最短路径、节点选项排序/文案等路径查找知识。
- `CardsPathFinderModal` 改为依赖该 Module。
- `cardsVisibleGraph` 不再承担 PathFinder 专属算法。
- 增加单测覆盖 BFS、无路径、同路径边 id、节点选项文案。

## 非目标

- 本切片不改变 PathFinder 弹窗视觉。
- 本切片不接后端 RelationshipPath/RoadSegment。
- 本切片不改变图上路径高亮样式。

## 用户故事

- 作为用户，我希望路径查找行为保持稳定。
- 作为维护者，我希望路径查找算法有自己的测试，而不是混在可见图构建工具里。
- 作为后续开发者，我希望补“路径解释”和统一路网事实源时，有明确的 PathFinder Module 可扩展。

## 输入输出

- 输入：当前可见 nodes、edges、起点 nodeId、终点 nodeId。
- 输出：`PathFinderResult | null`，包括 nodeIds 和 edgeIds。

## 影响范围

- `CardsPathFinderModal`
- `cardsVisibleGraph`
- 新增 `cardsPathFinder`
- 单元测试
- UA parity matrix

## 约束

- 当前路径算法保持双向 BFS 行为，与 UA 一致。
- 不改变现有 PathFinder test id。
- 不改变 `useCardsPathFinder` 对外状态接口。

## 风险

- 移动函数时可能遗漏 import。
- 节点选项文案如果变化，会影响用户选择路径节点的可读性。
- BFS edgeId 选择若改变，会影响图上路径高亮。

## 验收

- PathFinder 弹窗仍可打开。
- 选择 from/to 后仍可查找路径。
- 单测覆盖最短路径和文案。
- 3000 部署后真实页面无 console error。
