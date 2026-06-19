# 需求分析

## 背景

Cards 视图已经完成结构视图、领域视图、主题/命令面板/访问历史等 UA 对标能力，并新增了 `CardsKnowledgeGraph` 原型模块。但该原型还没有成为用户可进入的正式 Cards 视图模式。

用户要求持续推进 Understand Anything 全量对标，并允许对现有实现做架构化重构。当前切片目标是把已有 KnowledgeGraph 能力接入 Cards 主界面，形成可验证的第三种视图入口。

## 目标

- 在 Cards 视图中新增正式的「知识」模式入口。
- 桌面 Header 与移动端抽屉都能切换到知识模式。
- 知识模式复用当前 `CardsGraphModel` 构建 `CardsKnowledgeGraph`，先形成可运行、可选择、高亮一跳关系的端到端能力。
- 保持结构视图和领域视图现有行为不回退。
- 中英文文案完整接入，不硬编码按钮文案。

## 非目标

- 本切片不引入新的后端接口。
- 本切片不完成 UA 原生 KnowledgeGraph 数据格式的全量 ingestion。
- 本切片不重写 Cards 信息侧栏或解释面板。
- 本切片不改变结构视图的 ReactFlow 缩放、布局和筛选逻辑。

## 用户故事

- 作为代码地图使用者，我可以在 Cards 视图中从「结构 / 领域 / 知识」三种模式之间切换。
- 作为移动端使用者，我可以在移动抽屉中切换到知识模式。
- 作为探索者，我点击知识图中的节点后，可以复用 Cards 选择语义，看到节点与一跳关系的高亮。

## 输入输出

- 输入：当前页面已加载的 `CardsGraphModel`。
- 输出：知识图 SVG canvas，包含 layer/package/file/symbol 节点和 contains/defines/relation 等边。

## 影响范围

- Cards 视图模式类型。
- Cards Header 与移动端控制抽屉。
- Cards 主画布分支。
- Cards i18n 文案。
- Cards 前端测试与线上冒烟。

## 约束

- 必须先完成任务文档再改代码。
- 不能改动当前无关脏文件。
- 不能破坏 3000 现有部署能力。
- 需要保持默认中文展示，同时支持英文切换。

## 风险

- 知识模式如果直接复用 `revealNodeWithDetail`，可能触发结构视图导航状态变化；需要明确这是选择语义复用，不是 UA 原生 drill-in 的最终形态。
- SVG 知识画布不是 ReactFlow，需要确保不会影响结构视图的 fitView、键盘快捷键和移动抽屉。
- 当前 KnowledgeGraph 仍由 Cards 模型投影而来，后续接入 UA 原生数据时需要保持契约 guard。

## 验收

- 桌面 Header 出现「知识」模式按钮，点击后渲染 `cards-knowledge-canvas`。
- 移动抽屉出现「知识」模式按钮，点击回调传入 `knowledge`。
- 结构、领域、知识三种模式类型通过 TypeScript 编译。
- 相关单测通过，`tsc` 与 lint 通过。
- 部署到 3000 后，真实页面无 console error。
