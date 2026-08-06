# 现状分析

## 当前实现位置

- Cards 页面入口在 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`，当前直接渲染 `CardsGraphView`。
- Cards 主图组件在 `components/CardsGraphView.tsx` 和 `components/CardsGraphCanvas.tsx`，使用 ReactFlow。
- Cards 既有 domain 原型已拆成 `lib/cardsDomainGraph.ts`、`lib/cardsDomainElkLayout.ts`、`components/CardsDomainGraphCanvas.tsx`、`components/CardsDomainNodes.tsx`，这是本任务新增独立模块的主要结构参考。
- Cards 数据模型在 `lib/cardsModel.ts`，核心类型包括 `CardsGraphModel`、`CardsLayer`、`CardsPackage`、`CardsFile`、`CardsSymbol`、`CardsRelation`、`CardsFlowNode` 与 `CardsFlowEdge`。
- UA/V2 图参考在 `_v2/components/V2GraphView.tsx`，包含选中节点邻居集合、非相关淡化、community/layer 分组与 edge semantic style 的做法。

## 关键路径

1. `buildUaCardsModel` 将 map GeoJSON 转成 CardsGraphModel。
2. CardsGraphView 根据模型、筛选、搜索、导航状态生成当前 ReactFlow 节点和边。
3. Domain 模式已证明可在 Cards 目录内新增并行 builder/layout/canvas，不需要接主路由即可测试基础能力。
4. V2GraphView 对 selected node 构造 one-hop neighborhood，再将 selected/neighbor/faded 状态传给节点数据。

## 已知可复用点

- `d3-force` 已在 `web/app/package.json` 依赖中存在，`cardsModel.ts` 已使用它做 Cards force layout，不需要新增依赖。
- `CardsGraphModel.relations` 保留 source/target 原始实体、sourceNodeId/targetNodeId、relType、scope、aggregated，可用于生成知识边。
- `CardsGraphModel.layers/packages/files/symbols` 已包含 layer/package/file/symbol 层级，可用于构造 containment/definition 边与 community/layer 聚类键。
- 现有 Vitest 测试通过 `@/app/...` alias import Cards 模块，可沿用。

## 影响上下游

- 本任务新增模块不被路由 import，不改变运行时主图行为。
- 测试会 import 新增模块，影响范围限定在编译与测试类型检查。
- 不修改 locales，因此组件原型使用英文/代码态短标签，避免扩大国际化边界。

## 约束与缺口

- worktree 里没有 `web/app/node_modules`，主工作区有；验证阶段可临时软链并在完成后删除。
- 不允许修改 `cardsModel.ts`，因此新 builder 必须通过公开类型读取模型，不增加模型字段。
- 不接主路由意味着无法做页面级症状验证；本切片用组件渲染测试和纯函数测试证明核心契约。
