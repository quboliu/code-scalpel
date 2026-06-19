# 04 验证记录

## 1. 静态检查

- `gofmt -w pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go`
  - 结果: 通过。

## 2. 后端测试

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go test ./pkg/api/graph -run 'GraphAnalysisVersion|ProjectInsightsUsesLatestCodeAnalysis|CardsUaKnowledge|KnowledgeGraph'` | 先失败后通过 | 首次失败因测试 fixture 未创建 `graph_insight_snapshots` 表；补最小 schema 后通过 |
| `go test ./pkg/api/graph -run 'TestGetProjectInsightsUsesLatestCodeAnalysisVersion|TestLatestGraphAnalysisVersionIgnoresLaterNonAnalysisJobs'` | 首次失败 | 同上，属于测试 fixture 缺表 |
| `go test ./pkg/api/graph` | 通过 | 同包回归测试 |

## 3. 验证结论

已验证 graph-derived version helper 会忽略更晚完成的 artifact/layout/hook job；`GetProjectInsights` 在 code_analysis 与 artifact 两份 snapshot 同时存在时，选择 code_analysis 对应版本。
