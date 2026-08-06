# 方案设计

## 候选方案

### 方案 A：直接复用 ReactFlow

- 优点：与现有 Cards 主图和 domain 图一致，未来接入成本低。
- 缺点：需要 nodeTypes、edgeTypes、provider、样式配套，原型文件会更重；组件测试也更依赖 ReactFlow DOM。

### 方案 B：新增轻量 SVG skeleton

- 优点：不接主路由时依赖面小，组件只接 nodes/edges/selection/onSelect；可直接测试高亮 class/data 属性；不需要改 CSS。
- 缺点：未来如果接入主图，仍需再适配 ReactFlow 或更完整交互。

### 方案 C：只写数据层，不写组件

- 优点：最小风险。
- 缺点：不满足用户要求的 React component skeleton。

## 最终方案

采用方案 B。新增纯数据 builder、deterministic force layout 与 SVG component skeleton。布局模块用已有 `d3-force`，但固定节点初始位置、排序和 `randomSource`，使相同输入稳定输出；同时保持同步 tick，方便测试和后续 AFK 使用。

## 实施切片

1. Builder 切片：定义 `CardsKnowledgeNode`、`CardsKnowledgeEdge`、`CardsKnowledgeGraph`，从 `CardsGraphModel` 生成 layer/package/file/symbol 节点、contains/defines/relation 边，并计算 degree、radius、community/layer。
2. Selection 切片：提供 `deriveCardsKnowledgeSelection` 与 `applyCardsKnowledgeSelection`，输出 selected、neighbor、dimmed、highlightedEdge 状态。
3. Layout 切片：提供 `layoutCardsKnowledgeGraph`，使用 deterministic seed、community radial center、link/charge/collide/cluster force，同步 tick 后输出坐标。
4. Component 切片：`CardsKnowledgeGraphCanvas` 渲染 SVG，`CardsKnowledgeNodes` 渲染 node glyph 与 label；组件仅通过 props 接收数据与选择回调。
5. 测试切片：覆盖 builder 基础投影、layout 确定性、selection highlight/dim、组件点击选择。

## 变更点

- `cardsKnowledgeGraph.ts`：
  - 类型定义。
  - `buildCardsKnowledgeGraph(model)`。
  - `cardsKnowledgeEdgeVisual(type)`。
  - `deriveCardsKnowledgeSelection(graph, selectedNodeId)`。
  - `applyCardsKnowledgeSelection(graph, selectedNodeId)`。
- `cardsKnowledgeForceLayout.ts`：
  - `layoutCardsKnowledgeGraph(graph, options)`。
  - deterministic hash/jitter/PRNG。
  - stable clustering by `communityId`。
- `CardsKnowledgeGraphCanvas.tsx`：
  - SVG viewBox 计算。
  - edge line/path render。
  - pane click clear selection。
- `CardsKnowledgeNodes.tsx`：
  - node glyph render。
  - node selected/neighbor/dimmed data attributes。
- `ua-cards-knowledge-graph-prototype.test.tsx`：
  - fixture model。
  - 纯函数与组件测试。

## 接口与数据结构

- `CardsKnowledgeGraphCanvas` props：
  - `nodes: CardsKnowledgePositionedNode[] | CardsKnowledgeNode[]`
  - `edges: CardsKnowledgeEdge[]`
  - `selection?: string | null`
  - `onSelect?: (nodeId: string | null) => void`
  - `width?: number`
  - `height?: number`
- `CardsKnowledgeNode` 不引用 ReactFlow 类型，避免绑定主视图。
- `CardsKnowledgeEdge` 保存 `type`、`label`、`weight` 和预计算视觉字段，便于组件或未来 ReactFlow 适配。

## 兼容性

- 新模块没有被主路由 import，默认不会改变用户行为。
- 不修改现有 Cards 类型定义；只通过已有 public type 读取。
- 不新增 package dependency。

## 回滚方案

- 删除 5 个新增源码/测试文件与本任务文档即可回滚。
- 因未接主路由，运行时回滚风险低。

## 验证方案

- `npm test -- --run src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`
- `npm run lint`
- `npx tsc --noEmit`
- `git status --short` 确认 worktree clean。
