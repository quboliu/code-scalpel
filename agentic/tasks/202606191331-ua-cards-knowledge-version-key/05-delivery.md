# 05 交付总结

本轮将 UA KnowledgeGraph、Graph insights 与 insight drilldown 的版本边界从“最新成功 job”修正为“最新成功 code_analysis”。新增 `latestGraphAnalysisVersion` 作为 Neo4j 派生读模型的版本 helper，无成功 code_analysis 时仍返回 `none`，保持既有空版本语义。

新增测试覆盖:

- 更晚完成的 artifact/layout/hook job 不会改变 graph-derived version。
- `GetProjectInsights` 在 code_analysis snapshot 与 artifact snapshot 同时存在时，读取 code_analysis snapshot。

验证已通过:

- `go test ./pkg/api/graph -run 'GraphAnalysisVersion|ProjectInsightsUsesLatestCodeAnalysis|CardsUaKnowledge|KnowledgeGraph'`
- `go test ./pkg/api/graph`

闭环结论: 已完成本任务目标。后续仍可在 ADR 级任务中统一整理全仓 analysis version 体系，但本轮已修复 UA Knowledge 依赖链的版本键污染问题。
