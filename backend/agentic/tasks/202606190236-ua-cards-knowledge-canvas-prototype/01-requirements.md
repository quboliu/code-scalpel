# 需求分析

## 背景

Cards 图谱当前已有主视图、domain 视图与多组 UA parity 切片，但还缺一个可独立演进的 KnowledgeGraph 原型模块，用来对标 UA KnowledgeGraph 的布局、高亮和知识边视觉语义。本任务要求在独立 worktree 中新增原型文件，不接入主路由，不改动 CardsGraphView、CardsSidebar、CardsHeader、cardsModel 与 locales。

## 目标

- 新增 Cards KnowledgeGraph 的纯数据 builder，将现有 `CardsGraphModel` 投影成可复用的知识图节点与边。
- 新增 deterministic fallback / stable force layout，用已有依赖完成按 community/layer 聚类、按连接数缩放节点。
- 新增 React component skeleton，组件通过 `nodes`、`edges`、`selection`、`onSelect` props 渲染基础 SVG 原型。
- 覆盖布局确定性与选中节点高亮逻辑测试。
- 在独立分支本地 commit，不 push，不 merge main。

## 非目标

- 不接入 `/codesets/[id]/graph/cards` 主路由。
- 不修改 `CardsGraphView`、`CardsSidebar`、`CardsHeader`、`cardsModel`、`locales`。
- 不引入新的昂贵运行时依赖。
- 不完成最终产品视觉 polish，不替换现有 Cards 图谱。

## 用户故事

- 作为后续 UA KnowledgeGraph 对标开发者，我可以直接 import builder/layout/component，在不影响主视图的情况下验证 Cards 知识图投影。
- 作为维护者，我可以通过单元测试确认相同输入产生稳定布局，避免原型在不同运行间随机漂移。
- 作为交互设计验证者，我可以选中一个节点并看到自身、邻居、相关边高亮，非相关节点淡化。

## 输入输出

- 输入：`CardsGraphModel` 或已构造的 `CardsKnowledgeNode[]` / `CardsKnowledgeEdge[]`。
- 输出：`CardsKnowledgeGraph`、带坐标的 layout nodes、selection render state、基础 SVG 组件。

## 影响范围

- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph.ts`。
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeForceLayout.ts`。
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas.tsx`。
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeNodes.tsx`。
- 新增 `web/app/src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`。
- 新增本任务 `agentic/tasks/202606190236-ua-cards-knowledge-canvas-prototype/` 文档。

## 约束

- 必须从最新 `origin/main` 对齐后的 `main` 创建 worktree。
- 必须保持文件边界；如 TypeScript 必须扩大修改，应停止并报告。
- 文档使用新加坡中文。
- 验证需要跑目标测试、lint、tsc；若使用主工作区 `node_modules` 软链，验证后移除并记录。
- 本地 commit 后保持 worktree clean；不要 push。

## 风险

- CardsGraphModel 的关系端点可能落在 symbol/file/package 不同层级，builder 必须去重并保留可解释的 source/target。
- force layout 若有随机源，会造成测试不稳定；必须固定初始位置与随机源。
- 组件不接主路由，容易缺少真实页面验证；本切片以单元测试覆盖核心契约。

## 验收标准

- 目标新增文件存在，且不修改禁止文件。
- builder 能生成 layer/package/file/symbol 知识节点与知识边样式信息。
- layout 对相同输入输出一致，且节点半径随连接数缩放。
- selection 能标记 selected、neighbor、dimmed 与 highlighted edge。
- 目标测试、lint、tsc 已执行并记录结果。
- 本地 commit message 包含 `task: 202606190236-ua-cards-knowledge-canvas-prototype`。
