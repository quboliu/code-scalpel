# 01 需求分析

## 文档信息

- Task ID: 202606190930-ua-cards-container-foundation
- 需求标题: Cards 视图 UA ContainerNode 对标基础模型
- 日期: 2026-06-19
- 负责人: Codex

## 背景

Cards 视图正在持续对标 Understand Anything 原生 dashboard。上一轮已补齐 layer portal 跨层入口。下一块主要差距是 UA Structural Graph 的 `ContainerNode`：它会把 layer 内节点按 folder/community 聚合成容器，并在展开时显示内部节点。

该能力横跨数据派生、边聚合、布局缓存、展开状态和节点渲染。直接在 UI 中硬接会造成状态和布局逻辑混乱，因此本轮先建立 Cards 自己的 container 纯模型。

## 目标

- 移植 UA 的容器派生思想到 Cards 本地域模型。
- 支持基于路径的 folder grouping。
- 当 folder grouping 不适合时，支持基于关系拓扑的 community fallback。
- 支持容器内边与容器间聚合边拆分。
- 提供 Vitest 覆盖，作为后续 UI 接入的稳定基础。

## 非目标

- 本轮不渲染 container card。
- 本轮不实现展开/折叠状态。
- 本轮不改动 React Flow layout。
- 本轮不部署前端，除非后续切片接入 UI。

## 用户故事

- 作为开发者，我需要一个可测试的 container 派生模型，避免后续 UI 接入时把聚合规则写死在组件里。
- 作为用户，我最终希望大图可以像 UA 一样先看容器，再按需展开细节。

## 输入输出

- 输入：Cards 节点候选 `{ id, path }[]` 与边 `{ source, target, type }[]`。
- 输出：
  - `containers`: container id、名称、节点 id、策略。
  - `ungrouped`: 不进入容器的节点 id。
  - `intraContainer`: 容器内部边。
  - `interContainerAggregated`: 容器间聚合边。

## 影响范围

- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainers.ts`
- 新增 `web/app/src/__tests__/codesets/ua-cards-containers.test.ts`
- 新增任务文档

## 风险

- 纯函数若和 UA 行为不一致，后续 UI 会建立在错误模型上。
- community fallback 如果算法过重，会影响大型图交互性能。
- ID 规则不稳定会导致展开状态无法持久。

## 验收

- AC-1: folder strategy 能按 LCP 后第一段路径分组。
- AC-2: 单节点容器在合适条件下被压平到 `ungrouped`。
- AC-3: folder strategy 失效时可 fallback 到 community。
- AC-4: 容器边聚合保留方向和 count。
- AC-5: 测试和构建通过。
