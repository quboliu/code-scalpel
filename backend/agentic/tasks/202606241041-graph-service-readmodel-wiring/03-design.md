# 方案设计：Graph service 通过 readmodel Interface 获取 Raw/CFG readers

## 候选方案

### 方案 A：Graph service 内部调用 `readmodel.NewNeo4j`

做法：`NewService` 内部根据 Neo4j client 创建 readmodel，并取出 readers。

优点：调用方无需改动。

缺点：Graph service 仍负责生产 readmodel 构造时机；router 已经有 readmodel，会形成重复装配点。

### 方案 B：router 注入 readmodel，Graph service 只依赖最小 Interface

做法：在 `pkg/api/graph` 定义最小 `ReadModel` Interface：

- `RawReader() query.RawReader`
- `CFGReader() query.CFGReader`

`Service.WithReadModel(readModel ReadModel)` 取出 readers。router 把已创建的 `graphReadModel` 注入 Graph service。

优点：Graph service 不 import 具体 readmodel，也不 import `neo4jstore`；生产装配集中在 router/readmodel；测试可传 fake。

缺点：需要更新 router wiring；缺少注入时相关方法需要返回明确错误。

## 最终方案

采用方案 B。

## 变更点

- `pkg/graph/readmodel`：
  - `Readers` 增加 `CFG query.CFGReader`。
  - `NewNeo4j` 创建 `neo4jstore.NewCFGAdapter(client)`。
  - 新增 `CFGReader()`。
- `pkg/graph/query/memstore`：
  - 新增 `CFGFake`，让 `CFGReader` seam 也具备测试 Adapter。
- `pkg/api/graph.Service`：
  - 新增 `rawReader`、`cfgReader` 字段。
  - 新增最小 `ReadModel` Interface 与 `WithReadModel` 方法。
  - 新增 helper 统一处理 readmodel 未配置错误。
  - `ExecuteQuery`、`askQuestionRAG`、`askQuestionCypherOnly`、`GetFunctionCFG` 改用注入 readers。
- `pkg/api/router.go`：
  - 创建 `graphReadModel` 后通过 `WithReadModel` 注入 `graphService`。

## Interface 与数据结构变更

- 内部 Go Interface 新增：`pkg/api/graph.ReadModel`。
- 内部 readmodel facade 新增 `CFGReader()`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。

## 兼容性

`NewService` 仍保持原签名；测试和旧调用方不需要立即改动。只有调用 raw Cypher/CFG 的路径需要 readmodel，缺失时返回清晰错误。

## 回滚方案

如验证失败，回滚本提交即可恢复 Graph service 内部直接构造 `neo4jstore` Adapter 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
