# 02 现状分析

## 1. 当前实现位置

- `CardsExportMenu.tsx`
  - 通过 `useReactFlow()` 读取当前外层 flow 节点/边。
  - Graph JSON 调用 `buildCardsCurrentGraphExport(model, nodes, edges, viewport)`。
- `CardsGraphView.tsx`
  - 计算 `knowledgeGraph`，Knowledge 模式使用 `CardsKnowledgeGraphCanvas` 渲染。
- `CardsKnowledgeGraphCanvas.tsx`
  - 自己包了一层 `ReactFlowProvider`。

## 2. 当前调用链

1. `CardsGraphView` 外层由 `ReactFlowProvider` 包裹。
2. Header 中的 `CardsExportMenu` 使用外层 `useReactFlow()`。
3. Knowledge canvas 使用内层 provider，Header export 无法直接拿到 inner flow 实例。
4. 因此 Knowledge 模式下 Graph JSON 仍走 structural outer flow 数据。

## 3. 与 UA 原生差异

UA `ExportMenu` 的 JSON 导出从 dashboard store 中的 `graph` 读取，并按 persona/filter 得到当前 KnowledgeGraph。Cards 当前导出没有切换到 native/projected KnowledgeGraph。

## 4. 已有基础

- 前端已经有 `CardsKnowledgeGraph` 类型，包含 nodes/edges/tour/stats/nodeById/edgeById。
- `knowledgeGraph` 已在 `CardsGraphView` 中计算，可传入 Header 和 MobileControls。
- 现有 export payload 单测覆盖 structural graph、CSV、SVG 和 onboarding guide。

## 5. 结论

本轮不需要重构 canvas，只需要让 JSON 导出在 Knowledge 模式下走 `CardsKnowledgeGraph` payload，先修正最重要的数据语义。
