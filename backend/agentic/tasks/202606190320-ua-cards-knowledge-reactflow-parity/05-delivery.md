# 交付总结

本任务完成 Cards Knowledge 画布的 ReactFlow 迁移。

## 实施内容

- 重写 `CardsKnowledgeGraphCanvas`：保留外部 props 不变，内部从 SVG 改为 ReactFlow。
- 新增 Cards-local `knowledge-card` 节点类型，使用 UA 风格的左色条、类型、连接数、标题和摘要。
- 新增 Cards-local `knowledge-edge` 边类型，使用 smoothstep 路径，保留 `cards-knowledge-edge-*` 可观测 test id。
- 接入 ReactFlow `Background`、`Controls`、`MiniMap`、`fitView`、`minZoom/maxZoom`。
- 保留 `layoutCardsKnowledgeGraph` deterministic layout；selection 仅重算高亮/淡化，不重跑 layout。
- 删除旧 SVG 专用 `CardsKnowledgeNodes.tsx`，避免死代码。
- 更新 Knowledge 和 parity smoke 测试 mock，覆盖 ReactFlow canvas、节点选择、边高亮。

## 验证结果

- 目标 vitest：通过。
- TypeScript：通过。
- Lint：通过，仅仓库既有 warning。
- 生产构建与 3000 部署：通过。
- 真实浏览器验证：通过，ReactFlow 版 Knowledge 渲染 1984 节点 / 4733 边，MiniMap/Controls 存在，点击节点能显示侧栏，console error 为 0。

## 闭环结论

本任务已闭环。Cards Knowledge 画布现在已经从原型 SVG 过渡到 UA 对标所需的 ReactFlow 基座。下一步可以接收并整合并行 worker 的 UA 原生 knowledge adapter，把 `article/entity/topic/claim/source` 数据源接入当前 ReactFlow 画布。
