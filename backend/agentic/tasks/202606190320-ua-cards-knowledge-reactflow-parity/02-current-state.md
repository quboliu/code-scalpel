# 现状分析

## UA 原生实现

UA 参考路径：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/KnowledgeGraphView.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/CustomNode.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/utils/layout.ts`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/store.ts`

关键行为：

- `ViewMode = "structural" | "domain" | "knowledge"`。
- `KnowledgeGraphView` 使用 `ReactFlowProvider` 包裹内部组件。
- `computeLayout(graph)` 先计算度数、community、节点尺寸，再调用 `applyForceLayout`。
- layout 只随 graph/filter 变化，selection/search/tour 变化只重建视觉 node/edge。
- 节点复用 `CustomNode`。
- 边样式使用 `EDGE_STYLES`：
  - `related` 低透明细线。
  - `cites` 虚线 source 色。
  - `contradicts` 红色粗线并可 animated。
  - `builds_on`、`exemplifies`、`categorized_under`、`authored_by` 等有各自 stroke/dash/opacity。
- ReactFlow props：`fitView`、`fitViewOptions={{ padding: 0.15 }}`、`minZoom={0.05}`、`maxZoom={2}`、隐藏 attribution，带 `Background`、`Controls`、`MiniMap`。

## Cards 当前实现

- `CardsGraphView` 已有 `graphViewMode === 'knowledge'` 分支。
- `CardsKnowledgeGraphCanvas` 当前输出 SVG：
  - 自己画 `<line>` 边、marker、节点 glyph。
  - 使用 `layoutCardsKnowledgeGraph` 确定性布局。
  - `applyCardsKnowledgeSelection` 计算 selected/neighbor/dimmed/highlighted 状态。
- `CardsKnowledgeNodes` 只服务 SVG 节点 glyph。

## 已知差距

- 当前 Knowledge 画布不是 ReactFlow，缺少原生 pan/zoom/controls/minimap。
- 当前边为 SVG line，无法复用 ReactFlow 交互和 fitView。
- 当前节点 glyph 与 UA `CustomNode` 卡片风格不同。
- 当前测试虽然覆盖 canvas 和点击，但未覆盖 ReactFlow props/edge/node data。

## 并行状态

- 已启动 explorer 子代理核对 UA KnowledgeGraph ReactFlow 细节。
- 已启动 worker 子代理实现 UA 原生 knowledge graph adapter；该 worker 禁止修改 UI 热点文件。
