# 现状分析

## 当前实现位置

- RAG pipeline：`pkg/rag/pipeline.go`
- RAG context assembler：`pkg/rag/context.go`
- Graph query seams：`pkg/graph/query`
- Graph readmodel facade：`pkg/graph/readmodel/model.go`
- API composition root：`pkg/api/router.go`
- worker artifact composition root：`cmd/worker/main.go`

## 关键路径

1. `HybridRetriever` 已经依赖 `query.SearchReader`，不再依赖 Neo4j client。
2. `Pipeline` 仍保存 `neo4jClient *neo4j.Client`，用于 `GetGraphSchema`。
3. `ContextAssembler` 仍保存 `neo4jClient *neo4j.Client`，用于 Method 命中时的 `GetParentEntity`。
4. `query.GraphSchemaReader`、`neo4jstore.GraphSchemaAdapter`、`memstore.GraphSchemaFake` 已经存在。
5. `GetParentEntity` 尚无 query seam，返回 Neo4j 包内的 `VectorSearchResult`。
6. API router 当前调用 `rag.NewPipeline(graphReadModel.SearchReader(), r.neo4jClient, ...)`。
7. worker artifact profile 当前直接用 `neo4jstore.NewSearchAdapter(neo4jClient)` 与 `rag.NewContextAssembler(..., neo4jClient, ...)`。

## 已知问题

- `pkg/rag` 对 Neo4j client 的 import 使 RAG module interface 过宽。
- `NewPipeline` 既接收 `SearchReader` 又接收完整 Neo4j client，调用方需要理解两个层级的图谱依赖。
- `ContextAssembler` 的 parent context 行为无法在无 Neo4j 的单元测试里直接替换 adapter。

## 影响上下游

- 上游：composition root 需要从 `readmodel.Model` 或 `neo4jstore` adapter 取出 `GraphSchemaReader` 与 `ParentEntityReader`。
- 下游：RAG answer、retrieve、context assemble 的对外方法不变。
- 测试：可新增 memstore fake 覆盖 parent context 注入。

## deletion test

删除 RAG 对完整 Neo4j client 的依赖后，复杂度不会扩散到 RAG 内部；它只需要三种读能力。Neo4j row decoding 与 Cypher 细节集中在 `neo4jstore` adapter，RAG 的测试面变成 role-shaped Interface，module depth 提升。
