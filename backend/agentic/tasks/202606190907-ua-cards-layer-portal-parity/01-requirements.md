# 01 需求分析

## 文档信息

- Task ID: 202606190907-ua-cards-layer-portal-parity
- 需求标题: Cards 视图补齐 UA layer portal 跨层入口语义
- 日期: 2026-06-19
- 负责人: Codex

## 背景

用户要求持续推进 Cards 视图与 Understand Anything 原生 dashboard 的全量能力对标，并允许并行调研、架构性重构和连续迭代。当前已完成多轮主题、搜索、Knowledge、Domain、Tour、Navigation 等能力切片；本轮需要继续寻找还未对齐但能稳定推进的 UA 原生能力。

UA 原生 Structural Graph 在进入某个 layer 后，会通过 portal node 表示当前 layer 与其他 layer 的跨层连接。用户在 layer 内不只看到本层内部节点，还能看到“通往另一个 layer”的入口，并点击入口导航过去。

## 目标

- 在本地 Cards structural layer/package overview 中补齐跨层 portal 表达。
- 当当前 layer 内的 package 与其他 layer 的 package 存在关系时，展示一个目标 layer portal 卡片。
- portal 卡片展示目标 layer 名称和连接数，并沿用 UA 的虚线边、入口节点语义。
- 点击 portal 应切换到目标 layer 的 package overview。
- 不影响既有 package detail、Knowledge view、Domain view、搜索、筛选和导航历史语义。

## 非目标

- 不在本轮实现 UA container 展开/折叠的完整算法。
- 不改造现有 package/file/symbol 数据源。
- 不改变当前 Cards 视图入口和整体页面布局。
- 不引入新的后端接口或数据库结构。

## 用户故事

- 作为读图用户，我进入某个 layer 后，希望能看到当前 layer 与哪些外部 layer 有连接。
- 作为读图用户，我希望点击外部 layer 的 portal 后直接进入该目标 layer，而不是退回总览再手动找。
- 作为维护者，我希望该能力基于当前唯一图谱模型派生，不新增一套并行数据源。

## 输入输出

- 输入: `MapGeoJSON` 派生出的 `CardsGraphModel`，特别是 `relations`、`layers`、`layerByPackage`。
- 输出: `packageOverviewByLayer` 中新增 portal flow nodes 和 portal edges；前端可点击 portal 导航到目标 layer。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
- 相关 Cards model / navigation 测试

## 约束

- 必须保持现有 package/file/symbol 节点语义兼容。
- portal 是 navigation affordance，不应污染 package/file/symbol selection 信息。
- 搜索结果不需要把 portal 当作搜索目标。
- 所有落盘文档使用新加坡中文。

## 风险

- `CardsNodeKind` 扩展后可能影响筛选、样式、selection dimming 逻辑。
- layer overview 的节点数和边数增加，可能影响布局稳定性。
- 点击 portal 的导航行为若混进 node history，可能产生不符合 UA 的访问历史。

## 验收

- AC-1: layer package overview 能为跨层关系生成 portal 节点。
- AC-2: portal 节点通过虚线边连接到当前 layer 内相关 package。
- AC-3: 点击 portal 会进入目标 layer overview。
- AC-4: 原有 Cards model、navigation、search/knowledge 相关测试继续通过。
- AC-5: 3000 部署后的 Cards 页面可打开且无 console error。
