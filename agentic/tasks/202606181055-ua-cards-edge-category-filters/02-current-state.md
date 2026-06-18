# 02 现状分析

## 文档信息

- Task ID: `202606181055-ua-cards-edge-category-filters`
- 需求标题: Cards 边过滤器对齐 UA 边类别语义
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `/codesets/[id]/graph?view=cards`
- 关键页面: Cards Graph View
- 关键逻辑: Cards FilterPanel、Cards filters hook、Cards visible graph 工具。
- 配置位置: 无。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsFilterPanel.tsx` | 渲染过滤面板 checkbox | 是 |
| `useCardsFilters.ts` | 维护过滤器状态 | 是 |
| `cardsVisibleGraph.ts` | 计算初始过滤状态、激活状态和边/点可见性 | 是 |
| `cardsViewTypes.ts` | 定义过滤状态类型 | 是 |
| `locales.ts` | 过滤器文案 | 可能需要 |
| `ua-cards-*.test.ts` | Cards 测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击 FilterPanel checkbox
  -> CardsFilterPanel.onUpdate
  -> useCardsFilters.filters
  -> CardsGraphView 重新计算 filteredEdges/baseNodes
  -> CardsGraphCanvas 渲染可见边
```

### 2.2 关键调用说明

- `createInitialFilterState(model)` 当前把 `edgeTypes` 初始化为所有原始 relType。
- `CardsFilterPanel` 当前在“边类别”区循环 `availableEdgeTypes`，实际显示原始 relType。
- `isEdgeAllowedByFilters(edge, filters)` 当前按 split 后的原始 relType 判断，只要任一 relType 未被禁用即保留。

## 3. 当前实现机制

### 3.1 功能行为

- 节点类型和复杂度是布尔开关，默认全开。
- 层级 filter 使用 Set，默认空集表示不过滤。
- 边 filter 使用 `Record<string, boolean>`，key 是原始 relType。

### 3.2 关键逻辑

- 聚合边的 `relType` 可能是逗号分隔字符串。
- `contains` 人工加入 `allEdgeTypes(model)`，因此当前可被当作原始类型过滤。
- 未知 relType 当前会显示为一个独立选项。

### 3.3 已有保护/约束

- 边两端不可见时，边不会显示。
- 聚合边经过 `buildVisibleEdges` 后仍携带 relType 字符串。

## 4. 已知问题

- “边类别”标题和实际原始 relType 过滤不一致。
- 没有 UA `EDGE_CATEGORY_MAP`。
- 没有针对边过滤语义的本地测试。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards 可见图计算。
- FilterPanel。
- Header 中的 filter active 状态。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Cards graph model 产出的 `relType`。
- UA 源码中的边类别映射。

### 6.2 下游影响

- ReactFlow 显示的边集合。
- PathFinder 候选边会受当前过滤后图影响。
- 导出当前可见图时会跟随过滤结果。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少 UA 边类别语义；UI 与行为不一致。
- 后续设计重点: 在不破坏现有图谱数据兼容性的前提下，引入类别过滤并补测试。
