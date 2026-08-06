# 方案设计

## 候选方案

### 方案 A：保留 SVG，只补交互

优点是改动小。缺点是继续偏离 UA 原生实现，pan/zoom/minimap/controls 都要自己补，后续接 UA adapter 后还要再次重写。

### 方案 B：迁移 `CardsKnowledgeGraphCanvas` 到 ReactFlow

优点是接近 UA 原生实现，并复用项目已有 ReactFlow 依赖和测试 mock。缺点是需要重写节点/边转换和组件测试。

### 最终方案

采用方案 B。

## 设计要点

- `CardsKnowledgeGraphCanvas` 继续保持原 props：`nodes`、`edges`、`selection`、`onSelect`、`width/height/className/ariaLabel`。
- 内部用 `useMemo` 计算 positioned nodes，依赖只包含 nodes/edges/width/height，不包含 selection。
- 将 positioned nodes + `applyCardsKnowledgeSelection` 输出转换为 ReactFlow nodes/edges。
- ReactFlow node 使用新增 `knowledge` node type，先在 Cards 内部实现轻量 UA 风格节点卡片，不直接复用结构视图节点，避免 Cards code node 语义污染 knowledge。
- ReactFlow edge 使用 `smoothstep` 或默认曲线，样式来自现有 `CardsKnowledgeEdge.visual`，并补 UA 风格 highlight/dim/label/animated。
- ReactFlow 配置对齐 UA：
  - `fitView`
  - `fitViewOptions={{ padding: 0.15 }}`
  - `minZoom={0.05}`
  - `maxZoom={2}`
  - `proOptions={{ hideAttribution: true }}`
  - `Background`、`Controls`、`MiniMap`
- 点击空白调用 `onSelect(null)`，点击节点调用 `onSelect(nodeId)`。

## 实施切片

1. Helper 切片：在 `CardsKnowledgeGraphCanvas.tsx` 内或新 helper 中转换 ReactFlow nodes/edges。
2. Node 切片：新增 Knowledge ReactFlow node component，保留 selected/neighbor/dimmed 视觉状态。
3. Canvas 切片：替换 SVG root 为 ReactFlow。
4. 测试切片：更新 Knowledge 原型测试和 parity smoke mock，断言 ReactFlow 渲染、node data/onSelect、edge style。
5. 验证切片：目标测试、tsc、lint、部署、frontend-verify。

## 接口与数据结构

- 不改变 `CardsKnowledgeGraphCanvasProps`。
- 新增内部 node data：
  - `label`
  - `kind`
  - `summary`
  - `accent`
  - `degree`
  - `isSelected`
  - `isNeighbor`
  - `isDimmed`
  - `onSelect`

## 兼容性

- `CardsGraphView` 的 Knowledge 分支不需要改 props。
- 结构和领域视图不受影响。
- Adapter worker 后续产出的 `CardsKnowledgeGraphInput` 可直接喂给 ReactFlow canvas。

## 回滚方案

如 ReactFlow 迁移造成性能或交互问题，可回滚本任务 commit，恢复上一轮 SVG canvas。数据结构和后端无迁移风险。

## 验证方案

- 跑 Knowledge 原型测试、Cards parity smoke、移动 controls。
- 跑 `npx tsc --noEmit`。
- 跑 `npm run lint`。
- 部署 3000。
- 用 frontend-verify 关闭 onboarding 后点击 Knowledge，确认 ReactFlow 出现、节点点击接回侧栏、console error 为 0。
