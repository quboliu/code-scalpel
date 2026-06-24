# 交付总结：Analysis API readmodel seam 收口

## 任务目标

将 `/graph/analysis/*` 这组旧分析读接口从 handler 直接调用 Neo4j client 迁移到 readmodel seam，清除 `analysis_handler.go` 对 `*neo4j.Client` 的直接依赖。

## 实施内容

- 新增 `query.AnalysisReader`，覆盖当前 analysis handler 使用的只读查询方法。
- 新增 `neo4jstore.AnalysisAdapter`，逐方法委托既有 Neo4j client。
- 新增 `memstore.AnalysisFake`，用函数型 fake 支持 route 测试。
- 扩展 `readmodel.Readers`、`readmodel.NewNeo4j` 和 `AnalysisReader()` getter。
- 扩展 Graph service 的 `ReadModel` Interface 与 `WithReadModel` 注入。
- 将 `analysis_handler.go` 的 `resolveProject` 改为返回 `query.AnalysisReader`。
- 新增 fake 测试和 analysis route 测试。

## 关键决策

采用先建一个 `AnalysisReader` 的方案，而不是一次性拆成 Navigation、Dependency、CallChain、Quality、Snapshot 等多个 reader。原因是当前最明确的 friction 是 handler 直接依赖 Neo4j client；先把 seam 建起来，后续再按子域深化更稳。

本切片不处理 worker `NewService(db, neo4j, cfg.Graph)` 未显式 `WithReadModel` 的 composition-root 兼容问题。那是下一刀，避免把 handler seam 迁移和 composition root 行为调整混在同一个提交里。

## 验证结果

已执行并通过：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`

静态搜索确认 `analysis_handler.go` 不再 import `pkg/graph/neo4j`，也不再读取 `h.service.neo4jClient`。

## 未完成项

- `pkg/api/graph/service.go` 仍保留 `neo4jClient` 字段和 `NewService` 参数，但当前只作为构造兼容残留存在。
- `cmd/worker/main.go` 的 insights prebuilder 仍直接 `NewService(db, neo4j, cfg.Graph)`，未显式注入 `readmodel.NewNeo4j`；下一切片应处理 composition-root 兼容。

## 闭环结论

本任务已闭环。Analysis API handler 已收口到 `AnalysisReader` seam，Graph API handler/service 的 query Neo4j 直连已清空，测试和构建验证通过。
