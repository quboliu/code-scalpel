# 交付总结：Knowledge facts readmodel seam 收口

本切片已完成 Cards UA KnowledgeGraph / DomainGraph 的底层 knowledge facts 读取收口。`pkg/api/graph/knowledge_graph.go` 不再直接调用 `s.neo4jClient.GetProjectKnowledgeFacts`，而是通过 `query.KnowledgeReader` 读取事实；`DomainGraph` 也改为以同一 reader 的存在性判断 producer-ready。生产路径由 `neo4jstore.KnowledgeAdapter` 委托 Neo4j client，测试路径由 `memstore.KnowledgeFake` 提供 project-scoped facts。

## 已完成项

- 新增 `query.KnowledgeReader`。
- 新增 `neo4jstore.KnowledgeAdapter`。
- 新增 `memstore.KnowledgeFake` 与 fake 单测。
- `readmodel.NewNeo4j` 装配 `KnowledgeReader`。
- `Service.WithReadModel` 注入 `knowledgeReader`。
- `GetCardsUaKnowledgeGraph` / `GetCardsUaDomainGraph` 的 not-ready 判断改为 reader nil。
- `getCardsUaKnowledgeBaseGraph` 改为通过 `knowledgeReader.ReadKnowledgeFacts` 获取 facts。
- 补充 service path 测试，验证 fake KnowledgeReader 能产出 UA knowledge response，并保留 maxNodes budget。

## 验证结论

- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `go build ./cmd/...` 通过。
- `git diff --check` 通过。

## 未完成项

- 未迁移 `neo4j.GraphData` DTO 归属。
- 未迁移 `service.go` 里的 legacy graph/catalog/entity/file graph 直连。
- 未重构 KnowledgeGraph / DomainGraph builder 内部逻辑。

## 闭环结论

本切片已按设计闭环。Cards UA KnowledgeGraph / DomainGraph 的 facts 读取 Interface 更深，Graph service 对 Neo4j client 的直接认知减少，成功路径可通过 fake reader 验证；后续应继续清理 `pkg/api/graph/service.go` 剩余 Neo4j 直连点。
