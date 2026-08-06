# 现状分析

## UA 源码现状

参考路径：`agentic/references/understand-anything`，实际指向 `/home/quboliu/WorkSpace/Test/Understand-Anything`。

关键文件：

- `understand-anything-plugin/packages/core/src/analyzer/tour-generator.ts`
- `understand-anything-plugin/packages/core/src/__tests__/tour-generator.test.ts`
- `understand-anything-plugin/packages/dashboard/src/components/LearnPanel.tsx`

UA 的启发式 tour 逻辑：

- 分离 concept 节点和 code 节点。
- 用边构建入度和邻接关系。
- 从入度为 0 的入口节点开始做拓扑排序。
- 有 layer 时按拓扑顺序映射到 layer 分组。
- 无 layer 时按固定批次生成步骤。
- concept 节点作为最后的 Key Concepts 步骤。

## 本仓后端现状

关键文件：

- `pkg/api/graph/knowledge_graph_builder.go`
- `pkg/api/graph/knowledge_graph_types.go`
- `pkg/api/graph/knowledge_graph_semantic_assets.go`
- `pkg/api/graph/knowledge_graph_test.go`

当前 `BuildCardsUaKnowledgeGraph` 已返回 `Tour` 字段，但 `buildCardsUaKnowledgeTour(nodes)` 只看前 5 个节点，固定返回一个 `Neo4j knowledge overview` 步骤，不使用 edges / layers，也不能表达真实阅读路径。

语义资产合并后，`MergeCardsUaSemanticAssets` 会刷新 layer 的 nodeIds，但不会重新生成 tour。

## 本仓前端现状

关键文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeAdapter.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsLearnPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`

当前 adapter 解析 UA graph 时会丢弃 `tour`，`CardsKnowledgeGraph` 类型也没有 tour 字段。LearnPanel 内部直接调用 `buildCardsTourSteps(model, locale)`，只支持结构图 layer tour。`useCardsTour` 也直接依赖 `model.layers`，无法驱动 Knowledge tour 节点。

## 已知约束

- 不能引入第二事实源，tour 只能从 Neo4j-derived read model 派生。
- 前端必须过滤掉 adapter 丢弃后的 dangling tour nodeIds。
- 结构图现有导览行为应保持兼容。
