# 02 现状分析

## 文档信息

- Task ID: 202606190330-ua-cards-knowledge-native-adapter
- 需求标题: UA 原生 knowledge graph adapter 的 lib/test 切片
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cards knowledge 画布当前由 `CardsGraphView.tsx` 通过 `buildCardsKnowledgeGraph(model)` 生成数据，但本任务禁止修改该 UI 入口。
- 关键服务: 无服务端链路，本任务限前端 lib。
- 关键页面: Cards graph 页面存在 Knowledge 模式，但本切片不接 UI。
- 配置位置: `web/app/vitest.config.ts`、`web/app/tsconfig.json`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts` | UA graph kind/node/edge 类型词表 | 是，补齐 knowledge 边词表 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards.ts` | UA graph runtime guard 与 parse helper | 不直接改逻辑，词表扩展后 guard 自动接受 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph.ts` | 现有 CardsKnowledgeGraph 类型、构建、选择态 | 是，补充可复用的 knowledge 节点/边类型与视觉映射 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes.ts` | UA edge category map | 可能改，保持 knowledge category 覆盖新词表 |
| `web/app/src/__tests__/codesets/ua-cards-graph-contracts.test.ts` | UA graph contract 测试 | 是，更新 knowledge 边词表期望 |
| `web/app/src/__tests__/codesets/*` | Cards 相关 Vitest | 是，新增 adapter 测试 |
| `CardsGraphView.tsx`、`CardsHeader.tsx`、`CardsMobileControls.tsx`、CSS、部署脚本 | UI 热点与禁改范围 | 否，明确不触碰 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphView
  -> buildCardsKnowledgeGraph(CardsGraphModel)
  -> CardsKnowledgeGraphCanvas
  -> applyCardsKnowledgeSelection / layoutCardsKnowledgeGraph
```

UA 原生 knowledge graph 当前没有进入上述链路的 adapter。

### 2.2 关键调用说明

- `parseCardsUaKnowledgeGraph(value)` 只能判断输入是否符合 UA knowledge graph 结构。
- `createCardsKnowledgeGraph(nodes, edges)` 能建立 `nodeById`、邻接表、edge 索引与 stats，但当前只会在邻接表阶段跳过悬空边，不会从 `edges` 结果中移除悬空边。
- `applyCardsKnowledgeSelection(graph, selectedNodeId)` 只依赖 nodes、edges 与可选 `nodeById`，适合 adapter 输出复用。

## 3. 当前实现机制

### 3.1 功能行为

- `CardsKnowledgeGraph` 目前主要服务代码模型层级和关系，包括 layer/package/file/symbol 与 calls/references/reads/writes 等边。
- Knowledge canvas 根据 `CardsKnowledgeNode.kind`、`color`、`radius` 与 edge visual 渲染，不要求后端结构。

### 3.2 关键逻辑

- 节点排序由 `NODE_KIND_ORDER + communityId + label + id` 决定。
- 边排序由 `EDGE_TYPE_ORDER + source + target + relType` 决定。
- degree/radius 基于有效边权重计算。

### 3.3 已有保护/约束

- UA graph guard 会验证 kind、node type、edge type、direction、weight 与基础 metadata。
- 现有 `createCardsKnowledgeGraph` 会避免邻接表加入不存在端点，但不会诊断，也不会剔除 `edges` 数组里的悬空边。

## 4. 已知问题

- 没有 `cardsUaKnowledgeAdapter.ts`。
- `CARDS_UA_KNOWLEDGE_EDGE_TYPES` 缺少 `mentions`、`links_to`。
- 没有针对 UA knowledge 原生 graph 的 adapter 测试。
- 没有 adapter 级 diagnostics 约定。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards graph lib。
- Cards Vitest 单元测试。

### 5.2 相关接口

- 新增 adapter 函数接口。
- 新增或扩展 knowledge edge/node 视觉映射。

### 5.3 相关配置

- 无新增配置。

### 5.4 相关表结构 / 存储结构

- 不涉及。

## 6. 上下游影响

### 6.1 上游依赖

- UA graph 生产方输出必须满足 `CardsUaKnowledgeGraph` guard。
- 新增 `mentions`/`links_to` 后，上游可直接使用这两个边类型。

### 6.2 下游影响

- 下游 UI 后续可拿 adapter 输出传给现有 Knowledge canvas。
- 当前任务不改 UI 入口，因此不会改变用户可见路径。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少原生 knowledge adapter 与测试。
- 主要缺口: adapter、diagnostics、词表补齐、稳定性测试。
- 后续设计重点: 保持 fail-closed、确定性排序、无悬空边、复用现有 selection helper。
