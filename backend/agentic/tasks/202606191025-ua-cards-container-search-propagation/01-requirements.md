# 01 需求分析

## 文档信息

- Task ID: 202606191025-ua-cards-container-search-propagation
- 需求标题: Cards container 搜索命中传播
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

Cards view 已经支持 layer container、container 内部布局和展开后聚焦。折叠 container 会隐藏内部 package，如果搜索命中这些隐藏 package，画布需要把命中反馈到对应 container 上，否则用户会看到搜索结果但画布上没有明显承接。

## 2. 目标与非目标

### 2.1 目标

- collapsed container 汇总内部 child package 的 search hit。
- container 上显示命中高亮和命中数量。
- expanded container 中 child package 自己显示 search hit，container 不重复显示命中计数，避免双重提示。
- file/symbol 搜索命中需要先归属到 package，再传播到 collapsed container。
- 搜索输入过程不自动展开 container；搜索结果 reveal package 时，若 package 在 collapsed container 内，应只展开对应 container，避免 selection 被可见性逻辑清掉。

### 2.2 非目标

- 不重写全局搜索引擎。
- 不改变知识视图搜索。
- 不改变后端接口。

## 3. 用户故事

1. 作为使用者，我希望搜索命中折叠 container 内部 package 时，container 显示高亮，以便我知道命中在哪里。
2. 作为使用者，我希望点击搜索结果定位到 package 时，对应 container 自动展开，以便目标节点可见。
3. 作为维护者，我希望搜索命中传播是基于当前可见拓扑的派生逻辑，以便 file/symbol 命中也能经 package 投影到 container。

## 4. 输入与输出

- 输入: 查询词、原始 layer slice、container 派生映射、当前 expanded container set。
- 输出: 可见 container 的 `isSearchHit` 与 `searchHitCount`，搜索 reveal 前展开对应 container。

## 5. 影响范围

- `CardsGraphView`
- `cardsLayerContainers.ts`
- `CardsNodes.tsx`
- container/search 单测

## 6. 约束条件

- 不得让隐藏 child node 直接进入 React Flow。
- search propagation 必须支持 fuzzy/semantic 两种模式。
- 不影响 domain/knowledge view。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| container 命中计数不准 | 用户误判命中范围 | 中 | 单测覆盖 collapsed/expanded |
| reveal 后 selection 被清 | 搜索点击无效 | 中 | reveal package 前展开对应 container |
| 搜索态导致过度 dim | 图面可读性下降 | 中 | container 命中时纳入 searchHits |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | collapsed container 汇总 search hit | 输入 child hit 后 container id 进入 searchHits 且 count > 0 | US-1 |
| AC-2 | search reveal 自动展开 container | 点击命中 package 后 package node 可见 | US-2 |
| AC-3 | 回归通过 | 测试、构建、3000 冒烟通过 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
