# 交付总结：FileGraph readmodel seam 收口

本切片已完成 `GetFileGraph` 文件局部子图读取路径的 readmodel 收口。Graph service 不再直接调用 `s.neo4jClient.GetFileGraph`，而是通过 `query.FileGraphReader` 读取；生产路径由 `neo4jstore.FileGraphAdapter` 委托 Neo4j client，测试路径由 `memstore.FileGraphFake` 提供 project/file scoped 数据。

## 已完成项

- 新增 `query.FileGraphReader`。
- 新增 `neo4jstore.FileGraphAdapter`。
- 新增 `memstore.FileGraphFake` 与 fake 单测。
- `readmodel.NewNeo4j` 装配 `FileGraphReader`。
- `Service.WithReadModel` 注入 `fileGraphReader`。
- `GetFileGraph` 改为通过 `fileGraphReader.FileGraph` 读取。
- 补充 service path 测试，验证 injected FileGraphReader 和 `maxExternal=50`。

## 验证结论

- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `go build ./cmd/...` 通过。
- `git diff --check` 通过。

## 未完成项

- 未迁移 `neo4j.FileGraphResult` DTO 归属。
- 未迁移 legacy project/package/layout graph 直连。
- 未迁移 QA schema/enrichment 直连。

## 闭环结论

本切片已按设计闭环。文件局部子图读取的 Interface 更深，Graph service 对 Neo4j client 的直接认知减少，测试可通过 fake reader 覆盖 service path；后续应继续处理 legacy project/package/layout graph 或 QA schema/enrichment。
