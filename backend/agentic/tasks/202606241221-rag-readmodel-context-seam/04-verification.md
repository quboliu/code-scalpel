# 验证记录

## 静态检查

### `rg -n "pkg/graph/neo4j|neo4jClient|\\*neo4j\\.Client" pkg/rag`

结果：无匹配，命令返回 exit 1；这是预期结果。

说明：`pkg/rag` 不再 import、持有或在代码/注释中引用 Neo4j client 类型。

### `rg -n "NewPipeline\\(|NewContextAssembler\\(" --glob '*.go'`

结果：通过。

观察：

- API router 使用 `graphReadModel.SearchReader()`、`GraphSchemaReader()`、`ParentEntityReader()` 装配 `rag.NewPipeline`。
- worker artifact profile 使用 `readmodel.NewNeo4j(neo4jClient)` 取得 `SearchReader()` 与 `ParentEntityReader()`。
- RAG 测试使用 fake reader，无 Neo4j client。

## 测试

### `go test -count=1 ./pkg/rag ./pkg/graph/query/... ./pkg/graph/readmodel`

结果：通过。

覆盖范围：

- RAG retriever、pipeline、context assembler。
- 新增 parent entity query seam 的 memstore fake。
- Graph query adapters。
- readmodel facade getter。

### `go test -count=1 ./pkg/api/... ./pkg/worker`

结果：通过。

覆盖范围：

- API router 编译装配与 API 包测试。
- worker 包测试。

## 构建

### `go build ./cmd/server ./cmd/worker`

结果：通过。

说明：server 与 worker 两个入口在 RAG constructor 签名变更后均可编译。

## 格式检查

### `git diff --check`

结果：通过。

## 结论

RAG module 已从完整 Neo4j client 依赖收口到 role-shaped query readers：`SearchReader`、`GraphSchemaReader`、`ParentEntityReader`。`ContextAssembler` 同时依赖 `SourceFileReader` 而非 concrete files service，使 schema、parent context、source snippet 三段都可以通过 fake reader 在单元测试里验证。
