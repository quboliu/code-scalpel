# 01 需求分析

## 背景

Cards Knowledge 视图已经接入 native UA KnowledgeGraph，并包含 Neo4j facts、Lexicon、Graph Insights、Profile Card 和 Space 文档。但点击 native knowledge 节点时，右侧信息栏仍只理解结构图的 `CardsSelection`，导致 `article/source/claim/topic/entity` 的 `knowledgeMeta` 无法完整展示。

## 目标

- 点击 native Knowledge 节点时，在右侧信息栏展示节点详情。
- 展示 `label/kind/detail/subtitle/degree` 等已有字段。
- 对 Profile / Space 文档展示 `assetKind/path/excerpt`。
- 不影响结构视图、领域视图和既有代码节点详情。
- 保持实现小而干净，优先复用现有 sidebar 和 locale。

## 非目标

- 本轮不新增后端字段。
- 本轮不做编辑文档能力。
- 本轮不做复杂全文阅读器或 markdown renderer。
- 本轮不改 Knowledge force layout。

## 用户故事

作为用户，我点击 Knowledge 画布中的 Profile Card、Space 文档、claim 或 Lexicon 节点时，希望右侧信息栏显示这个知识节点的说明、来源路径和摘要，而不是回到项目概览。

## 输入输出

- 输入：Cards native knowledge graph node。
- 输出：Cards sidebar 中的 Knowledge node detail panel。

## 影响范围

- Cards frontend types / adapter。
- `CardsGraphView` 选中态接线。
- `CardsSidebar` 或新增 panel。

## 约束

- 不破坏 `CardsSelection` 的结构图详情。
- 不把大文本塞满界面；excerpt 需要截断/折行。
- 中英文 locale 至少要有基础标签。

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| native node 与结构 node 共用 selectedNodeId | sidebar 展示冲突 | 仅在 `graphViewMode === knowledge` 时使用 knowledge detail |
| adapter 未保留 metadata | 面板无数据 | 扩展 `CardsKnowledgeNode`，保留 `meta` |
| 文本过长 | 右侧栏难读 | CSS 折行和摘要限制 |

## 验收

- 点击 Profile Card / Space 文档节点后，右侧信息栏显示 Knowledge 详情。
- 详情包含路径和 excerpt。
- 结构图点击节点仍显示原 `InfoPanel`。
- 前端相关测试通过。
- 真实 3000 Cards Knowledge 冒烟通过，console error 为 0。
