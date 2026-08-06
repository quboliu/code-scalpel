# 01 需求分析

## 文档信息

- Task ID: 202606191331-ua-cards-knowledge-version-key
- 需求标题: UA Cards Knowledge 与 graph insights 版本键修正
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

Cards Knowledge 视图已经接入 UA-shaped KnowledgeGraph，并在上一轮加入 full-response cache。当前版本键仍来自 `buildProjectVersion`，它取“最新成功 job”的完成时间。artifact、hook、layout_rebuild 等后置 job 成功后，会改变 cache key 与 insight snapshot version，但 Neo4j 源码知识图谱本身并没有变化。

## 2. 目标与非目标

### 2.1 目标

- UA KnowledgeGraph 的 graph/cache version 只跟随最新成功 `code_analysis`。
- Graph insights 读模型同样使用最新成功 `code_analysis`，保证 UA semantic assets 能稳定读取同一版本的 insight snapshot。
- 保持 artifact/lexicon/profile 自身的 `analysis_version` 逻辑不变。

### 2.2 非目标

- 本轮不重构所有 graph API 的版本体系。
- 本轮不迁移 artifact `analysis_version` 从 job ID 到时间戳。
- 本轮不新增数据库结构。

## 3. 用户故事

1. 作为用户，我希望生成 profile/lexicon 后再次打开 Cards Knowledge，不会因为 artifact job 完成而错过已有 graph insights。
2. 作为维护者，我希望 graph-derived cache key 语义明确，后续做持久化 UA native graph 时不会把后置 job 当作源码图谱版本。

## 4. 影响范围

- `pkg/api/graph/service.go`
- `pkg/api/graph/knowledge_graph.go`
- `pkg/api/graph/knowledge_graph_test.go`
- 后端 focused tests

## 5. 风险点

| 风险点 | 影响 | 概率 | 应对 |
| --- | --- | --- | --- |
| 修改范围过大影响其他 graph API | 回归风险 | 中 | 本轮只改 UA Knowledge 与 insights/drilldown |
| 无 code_analysis 时行为变化 | 新项目可能返回空版本 | 低 | helper 仍返回 `none`，保持既有无版本语义 |
| artifact version 与 graph version 混用 | 读不到 lexicon/profile | 中 | artifact/lexicon/profile 继续走自身 latest succeeded run，不绑定本轮 graph version |

## 6. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | UA Knowledge version | `GetCardsUaKnowledgeGraph` 使用最新成功 `code_analysis` 版本 |
| AC-2 | Insights version | `GetProjectInsights` / `PrebuildProjectInsights` 使用最新成功 `code_analysis` 版本 |
| AC-3 | 后置 job 不污染 | 更晚的 artifact/layout/hook job 不会改变 graph-derived read model version |
| AC-4 | 验证闭环 | focused tests 与 `pkg/api/graph` 同包测试通过 |

## 7. 结论

- 是否进入现状分析: 是
- 是否存在阻塞: 无
