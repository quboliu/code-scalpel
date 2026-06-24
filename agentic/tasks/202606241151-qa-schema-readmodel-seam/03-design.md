# 方案设计：QA schema reader seam

## 候选方案

### 方案 A：把 schema 方法加入 GraphBrowseReader

做法：在 `GraphBrowseReader` 上新增 `GraphSchema(ctx, projectID)`。

优点：已有 Adapter 与 fake。

缺点：Graph browse 读取的是 graph/subgraph DTO，schema prompt 是 text-to-Cypher 所需的 textual schema；把两者合并会让 Interface 变浅，调用方需要知道 unrelated 方法。

### 方案 B：新增 GraphSchemaReader

做法：新增 role-shaped Interface：

```go
type GraphSchemaReader interface {
    GraphSchema(ctx context.Context, projectID string) (string, error)
}
```

生产 Adapter 委托 Neo4j client，fake 用于 service 测试。

优点：Interface 很小但语义清晰；schema prompt 读取和 graph browse DTO 读取分开，locality 更好；两个 Adapter 后 seam 真实存在。

缺点：新增一个 readmodel getter 与 wiring。

## 最终方案

采用方案 B。Graph schema 是 QA prompt 的输入事实，不是 graph browse/subgraph DTO，因此单独建 `GraphSchemaReader` seam。

## 变更点

- `pkg/graph/query/schema.go`
  - 新增 `GraphSchemaReader`。
- `pkg/graph/query/neo4jstore/schema_adapter.go`
  - 新增生产 Adapter。
- `pkg/graph/query/memstore/schema_fake.go`
  - 新增 fake reader。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `Schema`，`NewNeo4j` 装配 Adapter，新增 `GraphSchemaReader()`。
- `pkg/api/graph/service.go`
  - Service 增加 `schemaReader` 字段。
  - ReadModel Interface 增加 `GraphSchemaReader()`。
  - `WithReadModel` 注入 schema reader。
  - `askQuestionCypherOnly` 通过 helper 读取 schema，nil/error 时 fallback。
- 测试
  - 新增 schema fake 测试。
  - 扩展 readmodel model/service readmodel 测试。
  - 新增 QA schema readmodel service path 测试。

## Interface 与数据结构变更

- 新增内部 Go Interface `query.GraphSchemaReader`。
- 无 HTTP/SSE contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

生产 `readmodel.NewNeo4j` 会自动装配 `GraphSchemaAdapter`。未注入 reader 或读取失败时，`askQuestionCypherOnly` 继续使用 `"Schema unavailable"`，保持既有 best-effort 语义。

## 回滚方案

回滚本提交即可恢复 `askQuestionCypherOnly` 直接调用 `s.neo4jClient.GetGraphSchema` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
