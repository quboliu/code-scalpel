# 05 交付总结

## 文档信息

- Task ID: 202606241351-analysis-entity-relation-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 实体关系端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

继续收窄 legacy `query.AnalysisReader`，把 Graph analysis 中实体关系相关的四个 endpoints 迁移到 role-shaped `query.EntityRelationReader` seam，并保持 HTTP 外部行为兼容。

## 2. 实施内容

- Graph service `ReadModel` 增加 `EntityRelationReader()`，service 内部保存 `entityRelationReader`。
- `/graph/analysis/impact`、`/implementations`、`/interfaces-of`、`/field-access` 改用 entity relation resolver。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 删除四个实体关系方法。
- 新增 API route 测试，证明 impact endpoint 通过 `memstore.EntityRelationFake`。
- 更新 `AnalysisFake` 测试，让 legacy fake 覆盖剩余的质量分析能力。

## 3. 验证结果

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 静态搜索确认 legacy `AnalysisReader` 目标文件不再含实体关系方法。

## 4. 风险与回滚

本切片只改内部 Go Interface 和 HTTP handler 读模型注入，不改路由、请求参数、响应字段、Neo4j Cypher 或数据模型。若后续发现回归，可 revert 本任务 commit，恢复四个 endpoints 走 legacy `AnalysisReader`。

## 5. 闭环结论

本任务已闭环。`AnalysisReader` 已去掉完整一组实体关系职责，`EntityRelationReader` 成为 impact / implementations / interfaces-of / field-access 的统一 seam。下一步可以迁移质量分析 endpoints 到 `QualityReader`。
