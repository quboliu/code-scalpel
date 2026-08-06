# 02 现状分析

## 1. 当前实现

- `buildProjectVersion`
  - 查询 `jobs` 中项目最新成功 job，不过滤 `job_type`。
  - 返回 `completed_at` 时间戳；无成功 job 时返回 `none`。
- `latestCodeAnalysisVersion`
  - 已存在，过滤 `job_type = code_analysis`。
  - 当前用于 layout rebuild 入队，避免 layout 误用 artifact/hook 的完成时间。
- `GetCardsUaKnowledgeGraph`
  - 使用 `buildProjectVersion` 作为 graph/cache version。
- `GetProjectInsights` / `PrebuildProjectInsights` / `GetInsightDrilldown`
  - 同样使用 `buildProjectVersion`。

## 2. 问题根因

源码知识图谱和 graph insights 的真实版本边界是成功的 `code_analysis`。后置 artifact/hook/layout job 可能会在源码图谱不变的情况下更新 `completed_at`，导致:

- UA Knowledge cache key 变化，full-response cache 失效。
- insight snapshot 可能按 artifact job 时间戳读写，UA Knowledge 再按另一个版本读取时不稳定。
- graph-derived read model 版本语义不清晰，影响后续 UA native graph 持久化。

## 3. 可用基础

- `latestCodeAnalysisVersion` 已经存在，并已有 layout rebuild 测试覆盖。
- `GetProjectInsights` 命中 DB snapshot 时不依赖 Neo4j，可用测试直接证明版本选择。

## 4. 结论

新增 graph-derived version helper，内部复用 `latestCodeAnalysisVersion`，无 code_analysis 时返回 `none`。UA Knowledge、Graph insights 和 insight drilldown 改用该 helper。
