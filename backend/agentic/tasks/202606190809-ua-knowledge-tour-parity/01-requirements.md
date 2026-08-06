# UA Knowledge Tour 原生导览对标需求

## 背景

Cards 视图正在持续对标 Understand Anything。当前 `/api/v1/projects/:id/graph/knowledge` 已经返回 UA KnowledgeGraph 读模型，并包含 `tour` 顶层字段；但是后端只产出一个泛化导览步骤，前端 LearnPanel 仍基于结构图 layer 重新派生导览，不消费原生 KnowledgeGraph 的 `tour`。

UA 最新源码中 `generateHeuristicTour` 会根据节点、边、层级生成多步导览：优先从入口点或低入度节点开始，按拓扑关系推进，按 layer 分组，并把 concept / knowledge 类节点作为独立学习内容。我们需要把这套语义接入 Code Scalpel 的 Knowledge 读模型和 Cards Knowledge 模式。

## 目标

- 后端 `/graph/knowledge` 产出多步、稳定、可解释的 `tour`，不再只有一个泛化步骤。
- 前端 Cards Knowledge 模式的 LearnPanel 消费原生 KnowledgeGraph tour。
- Knowledge tour 运行时能高亮并定位 Knowledge 节点，而不是只定位结构图 layer。
- 保持 Neo4j 是唯一事实源，tour 是派生读模型，不引入第二事实源。

## 非目标

- 本切片不接入 LLM 实时生成 tour。
- 本切片不把 TourStep 作为 Neo4j 一等节点持久化。
- 本切片不重写结构图已有 layer tour，只让 Knowledge 模式优先使用原生 tour。

## 用户故事

1. 作为用户，我切到 Cards Knowledge 模式并进入学习模式时，希望看到基于 KnowledgeGraph 原生 `tour` 的导览步骤。
2. 作为用户，我点击导览步骤，希望图上对应 Knowledge 节点被高亮/选中，右侧说明对应当前步骤。
3. 作为开发者，我希望后端 producer 的 tour 生成逻辑可测试、确定性强，后续可以替换为 LLM 生成结果。

## 输入输出

- 输入：Neo4j facts、语义资产合并后的 UA KnowledgeGraph 节点、边、layer。
- 输出：`CardsUaTourStep[]`，每步含 `order/title/description/nodeIds/languageLesson`。

## 影响范围

- 后端：`pkg/api/graph/knowledge_graph_builder.go` 与相关测试。
- 前端：Cards Knowledge adapter、Knowledge graph 类型、LearnPanel、tour hook、GraphView 接线与相关测试。
- 部署：前端与后端镜像需要重新构建。

## 风险

- tour 生成过多节点会导致 LearnPanel 信息过密。
- Knowledge tour 节点和结构图 tour 节点共用选中状态，需避免结构图可见节点清理逻辑误清空。
- 若 backend tour 包含已被 adapter 丢弃的节点，前端需要 fail-closed 过滤。

## 验收

- 后端单测覆盖多步 Knowledge tour：入口/低入度节点在前，layer 分组稳定，空图返回空 tour。
- 前端单测覆盖 adapter 保留 tour、LearnPanel 在 Knowledge 模式展示原生 tour。
- 真实 3000 页面验证：切到 Knowledge 模式，进入学习模式，启动导览后 Knowledge 节点选中/高亮，右侧显示 Knowledge tour 内容，console error 为 0。
