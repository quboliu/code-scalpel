# 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsDiffOverlay.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDiffToggle.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

## 当前行为

`useCardsDiffOverlay()` 目前只创建本地 `diffMode` 状态，但 `changedNodeIds` 和 `affectedNodeIds` 都是空集合。于是：

- `CardsDiffToggle` 的 `hasDiff = changedCount > 0` 永远为 false。
- Diff 按钮默认禁用。
- 图例不会显示。
- 节点数据没有 diff 标记。
- 节点样式没有 changed / affected 样式。

## UA 参考

UA 原生 dashboard 会尝试加载 `diff-overlay.json`，读取：

- `changedNodeIds`
- `affectedNodeIds`

UA 插件侧 `diff-analyzer.ts` 的核心语义是：

- changedFiles 映射到文件节点。
- changed 文件的 contains 子节点也视为 changed。
- 与 changed 节点一跳相连的节点视为 affected。
- 收集 impactedEdges、affectedLayers、unmappedFiles，并可格式化为风险说明。

## 我们当前数据差异

我们没有直接使用 UA 的 `KnowledgeGraph`，而是 Cards 自己的 `CardsGraphModel`：

- package / file / symbol / layer 都有独立模型。
- `CardsRelation` 保存符号级关系，并有投影后的 `sourceNodeId` / `targetNodeId`。
- 隐藏符号会被投影到文件节点，因此 affected 计算必须兼顾 symbol id 与 projected node id。

## 已知问题

- Diff Overlay 目前是空壳。
- 后续真实 diff 数据来源未接入。
- 当前缺少 diff 计算的纯函数测试。
