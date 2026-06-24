# 05 交付总结

## 文档信息

- Task ID: 202606241400-analysis-quality-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 质量端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

继续收窄 legacy `query.AnalysisReader`，把 Graph analysis 中质量分析相关的四个 endpoints 迁移到 role-shaped `query.QualityReader` seam，并保持 HTTP 外部行为兼容。

## 2. 实施内容

- Graph service `ReadModel` 增加 `QualityReader()`，service 内部保存 `qualityReader`。
- `/graph/analysis/write-conflicts`、`/complexity`、`/dead-code`、`/goroutines` 改用 quality resolver。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 删除四个质量方法。
- 新增 API route 测试，证明 complexity endpoint 通过 `memstore.QualityFake`。
- 更新 `AnalysisFake` 测试，让 legacy fake 覆盖剩余的 snapshot 能力。

## 3. 验证结果

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 静态搜索确认 legacy `AnalysisReader` 目标文件不再含质量方法。

## 4. 风险与回滚

本切片只改内部 Go Interface 和 HTTP handler 读模型注入，不改路由、请求参数、响应字段、Neo4j Cypher 或数据模型。若后续发现回归，可 revert 本任务 commit，恢复四个 endpoints 走 legacy `AnalysisReader`。

## 5. 闭环结论

本任务已闭环。`AnalysisReader` 已去掉完整一组质量职责，`QualityReader` 成为 write-conflicts / complexity / dead-code / goroutines 的统一 seam。下一步可以迁移 snapshot endpoints 到独立 snapshot seam，并让 legacy `AnalysisReader` 退场。
