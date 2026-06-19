# 01 需求分析

## 背景

Cards KnowledgeGraph 已接入 Neo4j facts、Lexicon 和 Graph Insights。下一步要继续对齐 Understand Anything 的知识图体验，把项目中已有的 Profile Card 和 Space 文档作为知识图中的文档型资产展示出来。

## 目标

- 将 Profile Card 纳入 `/graph/knowledge` 输出，作为 UA `article` 或 `source` 节点。
- 将高价值 Space 文档纳入 `/graph/knowledge` 输出，作为 UA `article` 或 `source` 节点。
- 建立文档资产与已有代码/概念节点的可追溯关系。
- 保持 Neo4j / Postgres 现有资产为事实源，不新增生成流程。
- 控制节点数量和 payload 体积，避免 Knowledge 视图性能退化。

## 非目标

- 本轮不把 Profile / Space markdown 拆成大量自动 claim。
- 本轮不新增数据库 schema。
- 本轮不调用 LLM。
- 本轮不重写 Knowledge 画布布局。

## 用户故事

作为用户，我希望 Cards Knowledge 视图中能看到项目总览、文档说明、空间文档等 UA 风格知识资产，并能沿着这些文档追溯到相关代码或术语节点。

## 输入输出

- 输入：项目 ID、Profile artifact run、Project Space items/revisions、已有 UA KnowledgeGraph base。
- 输出：合并文档资产后的 UA `kind=knowledge` graph。

## 影响范围

- `pkg/api/graph` KnowledgeGraph producer。
- `internal/models` 的 artifact / space models。
- Cards Knowledge 前端只消费同一 graph contract，预期优先不改前端。

## 约束

- 文档节点必须有稳定 ID。
- 文档内容应摘要化或截断，不把大 markdown 原文完整塞入图节点。
- 只选高价值 Space 文档，必须限量。
- 所有文档边必须避免 dangling。

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Space 文档数量过多 | Knowledge 画布噪声和性能退化 | 限量、优先 profile/readme/summary 类文档 |
| 文档内容过长 | payload 膨胀 | summary 截断，正文只放 `knowledgeMeta.excerpt` |
| 文档与代码节点难以匹配 | 边稀疏 | 先用 path/term/evidence 的保守匹配，匹配不到也保留孤立文档节点 |
| markdown 自动拆 claim 不可靠 | 错误知识断言 | 本轮不拆 claim，只做 article/source |

## 验收

- `/graph/knowledge` 在 live 项目上输出 Profile / Space 文档节点。
- 文档节点类型符合 UA schema，并带稳定 `knowledgeMeta`。
- 空 Profile / Space 时仍 graceful fallback。
- `go test ./pkg/api/graph` 通过。
- 真实 3000 Cards Knowledge 能渲染，console error 为 0。
