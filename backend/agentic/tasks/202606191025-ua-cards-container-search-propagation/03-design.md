# 03 方案设计

## 文档信息

- Task ID: 202606191025-ua-cards-container-search-propagation
- 需求标题: Cards container 搜索命中传播
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- container 折叠时也能承接内部 child 的搜索命中。
- file/symbol 命中先归属 package，再承接到 collapsed container。
- 搜索输入不自动展开 container；显式 reveal package 后只展开对应 container。
- 保持搜索数据流局部化，不引入新 store。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 让 hidden child 也进入 React Flow | 搜索简单 | 违反可见拓扑，边和选择会混乱 | 否 |
| B | 在 container slice 暴露 child 映射，GraphView 聚合 hits | 改动局部，符合可见拓扑 | 需要多计算一次 raw hits | 是 |
| C | 重写搜索引擎按 container 建索引 | 能力完整 | 当前改动过大 | 否 |

## 3. 最终方案

- `buildCardsLayerContainerSlice` 在 container data 写入 `childNodeIds`，作为只读可见拓扑投影索引。
- `CardsGraphView` 在 structural mode 下计算：
  - `visibleHits = buildSearchHits(model, q, visibleGraphSlice.nodes, searchMode)`
  - `rawLayerHits = buildSearchHits(model, q, graphSlice.nodes, searchMode)`
  - `allSearchResults = buildSearchResults(..., limit=model规模)`，只用于 overlay 投影，不改变下拉框 5 条结果限制。
  - file/symbol result 通过 `packageNodeIdForCardsSelection` 归属到 package node id。
  - 对每个 visible container，统计其 hidden/child package 命中数，并把 container id 加入 `searchHits`。
- container data 增加 `searchHitCount`，renderer 显示小计数。
- `revealSelectionWithDetail` 对 package selection：若当前 layer container 折叠且包含该 package，先展开 container，再 reveal。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | container child 映射 | AFK | — | US-1 | 单测 |
| S-2 | search hit propagation | AFK | S-1 | US-1 | 单测 + DOM |
| S-3 | reveal 自动展开 | AFK | S-1 | US-2 | 组件/真实冒烟 |
| S-4 | 部署验证 | AFK | S-2/S-3 | 全部 | 3000 冒烟 |

## 5. 变更点清单

- `CardsNodeData` 增加 `childNodeIds`、`searchHitCount`。
- `CardsGraphView` 增加 container search propagation 和 reveal expand helper。
- `CardsNodes` container UI 显示 hit count。
- 单测覆盖 propagation helper 或 layer container data。

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: 前端 node data 增加运行时字段。
- 配置变更: 无。

## 7. 兼容性影响

- 仅 Cards structural view 受影响。
- 不影响 Map/domain/knowledge view。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| raw hits 多算导致性能下降 | 搜索输入卡顿 | 只在 structural 搜索态复用全量 search result，且下拉仍截断 5 条 | 输入响应和 console |
| reveal 展开错误 container | 目标不可见 | childNodeIds 单测 | DOM package 可见 |

## 9. 回滚方案

1. 回滚本任务 commit。
2. 重新部署前端。
3. 冒烟验证 Cards 搜索。

## 10. 验证方案

- `npm test -- ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx`
- `npm test`
- `npm run build`
- 3000 冒烟: 搜索 collapsed container 内 file/symbol/package，container 高亮并显示命中数；搜索输入不自动展开 container。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards structural view 的 layer container 搜索传播与显式 reveal 展开；不改后端、不改 knowledge view。
