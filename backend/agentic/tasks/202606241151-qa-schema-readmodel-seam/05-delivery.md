# 交付总结：QA schema readmodel seam 收口

## 任务目标

将 text-to-Cypher fallback 的 graph schema prompt 读取从 Graph API service 的 Neo4j 直连迁移到 readmodel seam，清掉 `pkg/api/graph/service.go` 中最后一个 `s.neo4jClient` query 直连。

## 实施内容

- 新增 `query.GraphSchemaReader`。
- 新增 `neo4jstore.GraphSchemaAdapter`，委托既有 `GetGraphSchema`。
- 新增 `memstore.GraphSchemaFake`，支持 schema fixture、错误注入和调用记录。
- 扩展 `readmodel.Readers` 与 `readmodel.NewNeo4j`，统一装配 schema reader。
- 扩展 Graph service 的 `ReadModel` Interface 与 `WithReadModel` 注入。
- 将 `askQuestionCypherOnly` 改为通过 `graphSchemaForQA` 读取 schema。
- 保留 schema reader nil、空字符串或错误时 fallback 到 `"Schema unavailable"` 的 best-effort 行为。
- 新增 fake 测试、readmodel wiring 测试和 service path 测试。

## 关键决策

采用新增 `GraphSchemaReader`，而不是继续扩展 `GraphBrowseReader`。原因是 schema prompt 是 text-to-Cypher 的 textual schema 输入，不是 graph/subgraph browse DTO；单独 Interface 能保持 seam 的 locality。

本切片不处理 `analysis_handler.go` 对 `service.neo4jClient` 的访问。那条路径是分析/写入桥接，不是 Graph service query readmodel 直连，后续需要单独审视。

## 验证结果

已执行并通过：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`

静态搜索确认：

- `pkg/api/graph/service.go` 不再调用 `s.neo4jClient.GetGraphSchema`
- `pkg/api/graph` 不再存在 `s.neo4jClient.` 形式的 query 直连

## 未完成项

- `pkg/api/graph/analysis_handler.go` 仍通过 `h.service.neo4jClient` 访问 Neo4j client。它属于分析/写入桥接路径，不属于本轮 query readmodel seam；下一阶段可审视是否需要改成更清晰的 analysis Module seam。

## 闭环结论

本任务已闭环。QA schema prompt 读取已收口到 `GraphSchemaReader` seam，Graph API service 的 query readmodel Neo4j 直连已清空，测试和构建验证通过。
