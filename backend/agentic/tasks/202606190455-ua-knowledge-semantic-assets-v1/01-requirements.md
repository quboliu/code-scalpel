# 01 需求分析

## 背景

当前 `/graph/knowledge` 已经使用专用 Neo4j facts source，解决了 UI 抽样和 `elementId` 问题。但输出主要还是代码实体派生图，尚未真正接入项目已有的语义资产，例如 Lexicon、Graph Insights、Profile / Space 文档。

UA 原生 KnowledgeGraph 不只是代码节点，还应该包含 `topic/entity/claim/source/article` 等知识节点。下一步要把已存在的后端语义资产纳入 producer。

## 目标

- 在 Neo4j code facts 基础上，合并 Lexicon 和 Graph Insights 的第一版语义节点。
- Lexicon 概念映射为 `topic`，Lexicon 符号映射为 `entity`。
- Graph Insights 热点、跨包调用、环依赖映射为 `claim`。
- 保持 Neo4j 和数据库资产为事实源，不调用 LLM。
- 输出仍符合 Cards UA KnowledgeGraph contract。

## 非目标

- 本轮不新增数据库 schema。
- 本轮不实时生成 Lexicon 或 Insights，只读取已有资产。
- 本轮不做 Profile Card / Space 文档的完整解析，除非已有读取方式非常直接。

## 用户故事

作为用户，我希望 Cards Knowledge 视图里不仅有函数/文件/包，还能看到项目术语、热点发现、依赖风险等更接近 Understand Anything 的知识表达。

## 输入输出

- 输入：项目 ID、Neo4j facts、`lexicon_terms`、`graph_insight_snapshots`。
- 输出：扩展后的 UA `kind=knowledge` graph。

## 影响范围

- `pkg/api/graph` producer / builder。
- 可能读取 `internal/models.LexiconTerm`、`internal/models.GraphInsightSnapshot`。
- 前端只消费同一 UA graph contract，预期无需改动。

## 约束

- 不允许引入第二事实源；语义节点必须能追溯到已有 DB / Neo4j 资产。
- 必须限制 Lexicon 和 Insights 节点数量。
- 必须稳定排序和稳定 ID。
- 必须避免 dangling edge 和 duplicate node。

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Lexicon / Insights 数据为空 | 图中没有语义资产 | 空资产时 graceful fallback 到 code facts |
| evidence JSON 格式不统一 | 连边失败或 dangling | evidence 解析 fail-soft；只对已存在代码节点连边 |
| claim 太多 | 画布噪声 | 每类限量，排序稳定 |
| 语义节点 ID 冲突 | 节点覆盖 | 使用 `lexicon:*`、`claim:*` 命名空间 |

## 验收

- `/graph/knowledge` 输出包含 code facts 节点，也能在有数据时包含 Lexicon/Insights 节点。
- 空 Lexicon/Insights 不影响现有 Knowledge 视图。
- 自动化测试覆盖 Lexicon/claim 合并和重复/悬空过滤。
- 真实 3000 Cards Knowledge 仍可渲染，console error 为 0。
