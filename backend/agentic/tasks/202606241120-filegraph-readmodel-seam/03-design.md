# 方案设计：FileGraph reader seam

## 候选方案

### 方案 A：把 `GetFileGraph` 塞进 CatalogReader

做法：扩展上一切片的 `CatalogReader`，增加 `FileGraph` 方法。

优点：少一个 Interface。

缺点：Catalog 是实体目录，FileGraph 是文件局部子图；两者的调用语义、预算参数和 UI 入口不同。塞进同一个 Interface 会降低 Depth 和 Locality。

### 方案 B：新增独立 FileGraphReader

做法：

```go
type FileGraphReader interface {
    FileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*neo4jclient.FileGraphResult, error)
}
```

生产 `neo4jstore.FileGraphAdapter` 委托 Neo4j client，测试使用 `memstore.FileGraphFake`。

优点：Interface 与文件局部子图概念一致；service path 可用 fake reader 覆盖；后续 DTO 迁移集中在这一 seam。

缺点：新增一个小 Interface，当前方法数只有一个。

## 最终方案

采用方案 B。虽然方法数只有一个，但它有两个 Adapter，且对应独立 UI 入口和独立读取预算，因此是实际 seam。

## 变更点

- `pkg/graph/query/file_graph.go`
  - 新增 `FileGraphReader`。
- `pkg/graph/query/neo4jstore/file_graph_adapter.go`
  - 新增生产 Adapter。
- `pkg/graph/query/memstore/file_graph_fake.go`
  - 新增 fake reader，支持按 project/filePath 返回 result 或 error，并记录 maxExternal。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `FileGraph query.FileGraphReader`。
  - `NewNeo4j` 装配 `neo4jstore.NewFileGraphAdapter(client)`。
  - 新增 `FileGraphReader()`。
- `pkg/api/graph/service.go`
  - `Service` 增加 `fileGraphReader`。
  - `ReadModel` Interface 增加 `FileGraphReader()`。
  - `WithReadModel` 注入。
  - `GetFileGraph` 改为使用 `fileGraphReader.FileGraph`。
- 测试
  - readmodel wiring 测试覆盖 FileGraphReader。
  - memstore fake 测试覆盖 project/file scoped result。
  - service path 测试覆盖 injected FileGraphReader 和 `maxExternal=50`。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.FileGraphReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`NewService` 签名不变；生产 `NewService` 仍通过 `readmodel.NewNeo4j(neo4jClient)` 装配 readers。未注入 reader 时，`GetFileGraph` 返回 `ErrGraphReadModelNotConfigured`。

## 回滚方案

回滚本提交即可恢复 `GetFileGraph` 直接调用 `s.neo4jClient.GetFileGraph` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
