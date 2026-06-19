# 需求分析

## 背景

Cards 视图已接入 Knowledge 第三模式，但当前画布仍是前一轮原型 SVG。UA 原生 `KnowledgeGraphView` 使用 ReactFlow、`CustomNode`、force layout、MiniMap、Controls、Background，并在 selection/search/focus 改变时只更新视觉状态，不重新布局。

用户要求持续推进 UA 全量对标，不能停在原型阶段。本任务目标是把 Cards Knowledge 画布迁移到更接近 UA 原生的 ReactFlow 交互模型。

## 目标

- 将 `CardsKnowledgeGraphCanvas` 从 SVG 渲染迁移到 ReactFlow 渲染。
- 保留当前 `CardsKnowledgeGraph` 数据模型和 `layoutCardsKnowledgeGraph` 确定性布局。
- 保留 Knowledge 节点点击接回 Cards selection/sidebar 的能力。
- 增加 Background、Controls、MiniMap、ReactFlow fit/min/max zoom 等 UA 原生交互。
- 确保 selection 只影响高亮/淡化，不触发布局重算。

## 非目标

- 本任务不接入后端 `knowledge-graph.json`。
- 本任务不修改 Header/移动抽屉视图入口。
- 本任务不重写侧栏详情字段。
- 本任务不改结构视图、领域视图和地图色块视图。

## 用户故事

- 作为 Cards 使用者，我进入 Knowledge 视图后，画布交互应更接近 UA：可缩放、可拖拽画布、可用 controls 和 minimap。
- 作为探索者，我点击节点后，当前节点一跳邻居和边被高亮，其余元素淡化，布局不跳动。
- 作为后续开发者，我可以继续把 UA 原生 knowledge graph adapter 接进这个 ReactFlow 画布，而不需要再次重写主画布分支。

## 输入输出

- 输入：`CardsKnowledgeNode[]`、`CardsKnowledgeEdge[]`、选中节点 id。
- 输出：ReactFlow nodes/edges，包含 UA 风格节点卡片、边样式、MiniMap、Background、Controls。

## 影响范围

- `CardsKnowledgeGraphCanvas.tsx`
- `CardsKnowledgeNodes.tsx` 是否保留由实施决定；若不再使用，应删除或保留为纯历史兼容需要。
- KnowledgeGraph 原型测试和 parity smoke。
- 可能新增 Knowledge ReactFlow 转换 helper。

## 约束

- 必须保持结构/领域视图不回退。
- 不能和并行 adapter worker 修改同一批 UI 热点文件。
- 需要真实前端症状级验证。
- 继续避开当前两个无关脏文件。

## 风险

- ReactFlow mock 测试需要适配 Knowledge canvas。
- 如果把 layout 放在 render 状态变化路径中，选中节点会造成布局抖动。
- 大图 1984 节点 / 4733 边可能比 SVG 更吃性能，需要保持 memo 边界清楚。

## 验收

- Knowledge 视图渲染 ReactFlow，而不是 SVG root。
- Knowledge 节点和边数量与输入数据一致或有明确过滤规则。
- 点击节点后高亮一跳关系，侧栏仍显示选中信息。
- 目标测试、TypeScript、lint 通过。
- 部署到 3000 后真实页面无 console error，Knowledge 画布可见且可交互。
