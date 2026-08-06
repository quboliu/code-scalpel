# 05 交付总结

## 文档信息

- Task ID: 202606241333-analysis-dependency-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 依赖端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

继续收窄 legacy `query.AnalysisReader`，把 Graph analysis 中包依赖/耦合相关的四个 endpoints 迁移到 role-shaped `query.DependencyReader` seam，并保持 HTTP 外部行为兼容。

## 2. 实施内容

- 在 `query.DependencyReader` 中新增 `PackageImports()`，并新增 query DTO `ImportRelations` / `ImportEntry`。
- 在 `neo4jstore.DependencyAdapter` 中新增 imports 映射，继续委托既有 Neo4j client。
- 在 `memstore.DependencyFake` 中新增 imports 脚本函数与调用记录，并补单测。
- Graph service `ReadModel` 增加 `DependencyReader()` 注入，service 内部保存 `dependencyReader`。
- `/graph/analysis/imports`、`/transitive-deps`、`/circular-deps`、`/coupling` 改用 dependency resolver。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 删除四个依赖方法。
- 新增 API route 测试，证明 imports endpoint 通过 `memstore.DependencyFake`。

## 3. 验证结果

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 静态搜索确认 legacy `AnalysisReader` 目标文件不再含依赖方法。

## 4. 风险与回滚

本切片只改内部 Go Interface 和 HTTP handler 读模型注入，不改路由、请求参数、响应字段、Neo4j Cypher 或数据模型。若后续发现回归，可 revert 本任务 commit，恢复四个 endpoints 走 legacy `AnalysisReader`。

## 5. 闭环结论

本任务已闭环。`AnalysisReader` 已去掉完整一组依赖职责，`DependencyReader` 成为 package imports / transitive deps / circular deps / coupling 的统一 seam。下一步可以继续迁移调用关系 endpoints 到 `CallGraphReader`。
