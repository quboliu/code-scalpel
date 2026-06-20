# 02 现状分析

## 文档信息

- Task ID: 202606192324-ua-cards-performance-budget
- 需求标题: UA Cards 大图性能预算与缓存一致性
- 日期: 2026-06-19
- 负责人: Worker J

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 关键服务: `cardsPathFinder.ts`、`cardsKnowledgeSearch.ts`、`cardsDomainSearch.ts`、`cardsExportPayloads.ts`、`cardsKnowledgeForceLayout.ts`
- 关键页面: Cards graph view 及其 knowledge/domain/source-aware 子视图。
- 配置位置: 无。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `cardsPathFinder.ts` | 构建路径查找 source，执行无向 BFS | 是 |
| `cardsKnowledgeSearch.ts` | KnowledgeGraph 搜索候选与 Fuse/semantic 查询 | 是 |
| `cardsDomainSearch.ts` | DomainGraph 搜索候选与 Fuse/semantic 查询 | 是 |
| `cardsExportPayloads.ts` | JSON/SVG/PNG 导出 payload 与 clean SVG 生成 | 是 |
| `cardsKnowledgeForceLayout.ts` | KnowledgeGraph deterministic force layout | 是 |
| `CardsKnowledgeGraphCanvas.tsx` | 未定位节点时调用 knowledge layout | 可能少量接线 |
| `CardsGraphView.tsx` | 组装搜索结果和搜索 hit | 可能少量接线 |
| `web/app/src/__tests__/codesets/*` | UA Cards helper 测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户搜索 / 路径查找 / 导出
  -> CardsGraphView / CardsPathFinderModal / CardsExportMenu
  -> cards/lib 纯 helper
  -> React Flow 视图状态或导出文件
```

### 2.2 关键调用说明

- `CardsGraphView` 在 `useMemo` 中根据 view mode 调用 structural/domain/knowledge 搜索 helper。
- `CardsPathFinderModal` 调用 `findShortestVisiblePath(source.edges, fromNodeId, toNodeId)`。
- `CardsExportMenu` 调用 `buildCardsActiveGraphExport` 和 `buildCardsActiveGraphSvg`，PNG 由 SVG 再转 canvas/blob。
- `CardsKnowledgeGraphCanvas` 对缺少 `x/y` 的 knowledge nodes 调用 `layoutCardsKnowledgeGraph`。
- `cardsExportPayloads.ts` 的 knowledge SVG 导出也调用 `layoutCardsKnowledgeGraph`。

## 3. 当前实现机制

### 3.1 功能行为

- PathFinder source 会按当前 view 生成可选节点与边；BFS 成功返回 nodeIds/edgeIds，失败返回 `null`。
- Domain/Knowledge 搜索会为所有节点构建候选，并按 fuzzy 或 semantic 模式排序返回结果。
- SVG 导出先取可见图，再计算 bounds，拼接 edge path 与 node rect/text。
- Knowledge layout 先生成 deterministic fallback positions，再用 d3-force 跑固定 tick 数。

### 3.2 关键逻辑

- PathFinder 现有 BFS 建 full adjacency，无访问上限。
- 搜索现有 Fuse 索引在每次 search helper 调用时从候选重建。
- 导出 SVG 对所有可见节点/边循环生成字符串；knowledge SVG 会先为全图布局。
- Knowledge layout 的 tick 数随节点增长到 240 上限，但无节点/边预算，也无 cache key。

### 3.3 已有保护/约束

- 导出在无 active graph 或无 visible nodes 时返回 `null`。
- Path source 已有 `disabledReason` 字段，但目前只由 unsupported source 使用。
- Knowledge fallback positions 是 deterministic 的，适合作为大图 fallback 但目前没有预算控制。
- 现有测试覆盖 source-aware 搜索、导出和 PathFinder 基本正确性。

## 4. 已知问题

- 大图搜索/路径/导出/layout 都缺少明确性能预算。
- 超大图场景下没有统一理由字符串，调用方难以解释为什么功能被禁用。
- Knowledge layout 对相同输入没有 deterministic memo，导出与 Canvas 都可能重复计算。
- SVG/PNG 导出大图时可能先做昂贵布局或拼接，再失败。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- UA Cards helper 层。

### 5.2 相关接口

- 前端内部 helper 函数，不涉及网络接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Graph model、DomainGraph、KnowledgeGraph 数据结构。
- React Flow nodes/edges 与 viewport。

### 6.2 下游影响

- PathFinder modal 会依赖 source 的 `disabledReason` 来禁用。
- ExportMenu 当前只能区分 `null` 与成功结果，本切片保持兼容，超预算可返回 `null`。
- 搜索 UI 继续消费结果数组和 hit set；超预算时 helper 可 fail-closed 为空结果。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，大图预算和 cache parity 缺失。
- 主要缺口: 统一预算 helper、BFS 上限、搜索预算、导出 SVG/PNG 保护、layout memo。
- 后续设计重点: 保持业务结果正确性，优先 fail-closed 与 focused tests。
