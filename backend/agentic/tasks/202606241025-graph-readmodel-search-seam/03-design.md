# 方案设计：新增 readmodel Module 并迁移 SearchReader 装配

## 候选方案

### 方案 A：在 `pkg/api/graph.Service` 上暴露 `SearchReader`

做法：给 Graph HTTP Service 加 `SearchReader()` 方法，由它返回 `neo4jstore.NewSearchAdapter`。

优点：改动少，API runtime 已持有 `graphService`。

缺点：把 read-model 装配放进 HTTP 业务 Service，会让 Graph API Service 更胖；后续 MCP/worker/artifact 不能自然复用这个 seam。

### 方案 B：新增 `pkg/graph/readmodel` Module

做法：新增 readmodel facade，集中把生产 Neo4j client 装配成 `pkg/graph/query` 下的 read-only Interfaces；本切片只暴露 `SearchReader()`。

优点：Module 位置属于 graph 领域层，不依赖 HTTP；后续 Traversal/Insight/Raw/CFG 可以继续迁入；删除测试成立，删除它会让 Adapter 构造重新散回多个调用点。

缺点：首个切片的 Module 较薄，需要后续切片继续加深。

## 最终方案

采用方案 B。

新增 `pkg/graph/readmodel`：

- `Model`：read-model facade。
- `New(search query.SearchReader)`：测试/组合用构造函数。
- `NewNeo4j(client *neo4j.Client)`：生产构造函数，内部创建 `neo4jstore.NewSearchAdapter`。
- `SearchReader()`：返回 `query.SearchReader`。

调整调用点：

- `pkg/api/router.go` 创建 `graphReadModel := readmodel.NewNeo4j(r.neo4jClient)`。
- `pkg/rag.NewPipeline` 签名增加 `search query.SearchReader`，pipeline 内不再构造 `neo4jstore`。
- `agentRuntimeDeps` 增加 `graphSearch query.SearchReader`，Unified QA runtime 用这个 Interface 创建 `HybridRetriever`。

## 实施切片

1. 新建 readmodel Module 和最小测试。
2. 改 `rag.NewPipeline` 签名，移除 `neo4jstore` import。
3. 改 router wiring，把同一个 `SearchReader` 传给 RAG pipeline 与 Unified QA runtime。
4. 改 agent runtime builder，移除 `neo4jstore` import。
5. 运行目标包测试、server build、diff 检查。

## Interface 与数据结构变更

- 内部 Go 构造函数 `rag.NewPipeline` 签名变化。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无 JSON DTO 变化。

## 兼容性

`rag.NewPipeline` 当前只有 router 一个调用点，签名迁移可一次完成。`HybridRetriever` 的外部行为不变。

## 回滚方案

如验证失败，回滚本提交即可恢复为 `rag.Pipeline` 与 Unified QA runtime 内部直接创建 `neo4jstore.SearchAdapter` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/readmodel ./pkg/rag ./pkg/api`
- `go test ./pkg/api/...`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `git diff --check`
