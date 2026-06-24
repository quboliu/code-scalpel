# 方案设计：新增 CodeDisplayReader seam

## 候选方案

### 方案 A：直接把 CodeDisplay DTO 搬到 `pkg/graph/query`

做法：把 `CodeDisplayBudget`、`CodeDisplayProjection` 及相关 DTO 从 `pkg/graph/neo4j` 迁到 query/readmodel 层。

优点：包语义更干净，query seam 不依赖 Neo4j DTO。

缺点：涉及 projection assembler、builder、测试和大量引用，改动面大，不适合作为当前小步切片。

### 方案 B：新增 seam，暂时沿用现有 DTO

做法：在 `pkg/graph/query` 定义：

```go
type CodeDisplayReader interface {
    ReadCodeDisplayProjection(ctx context.Context, projectID string, budget neo4j.CodeDisplayBudget) (*neo4j.CodeDisplayProjection, error)
}
```

`*neo4j.Client` 已自然满足该 Interface。`readmodel.Model` 暴露 `CodeDisplayReader()`，Graph service 通过 injected reader 调用。

优点：改动集中，快速减少 Graph service 对 Neo4j client 的直连；后续 DTO 搬迁可单独做。

缺点：query seam 暂时仍引用 `neo4j` DTO。

## 最终方案

采用方案 B。

## 变更点

- `pkg/graph/query`：
  - 新增 `CodeDisplayReader` Interface。
- `pkg/graph/query/memstore`：
  - 新增 `CodeDisplayFake`，用于 service/readmodel 测试。
- `pkg/graph/readmodel`：
  - `Readers` 增加 `CodeDisplay query.CodeDisplayReader`。
  - `NewNeo4j` 将 `client` 作为 `CodeDisplayReader` 注入。
  - 新增 `CodeDisplayReader()`。
- `pkg/api/graph`：
  - `ReadModel` Interface 增加 `CodeDisplayReader()`。
  - `Service` 增加 `codeDisplayReader` 字段。
  - `WithReadModel` 注入该 reader。
  - `GetCardsUaCodeGraph` 使用 injected reader；缺失时返回 `ErrCardsUaCodeGraphNotAvailable`。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.CodeDisplayReader`。
- `pkg/api/graph.ReadModel` 内部 Interface 扩展。
- 无 HTTP contract、DTO JSON、数据库 schema 变化。

## 兼容性

`NewService` 签名不变；未注入 readmodel 的测试和调用仍可创建 service。只有 CodeGraph producer 路径需要 CodeDisplayReader，缺失时保持 204 行为。

## 回滚方案

回滚本提交即可恢复 `GetCardsUaCodeGraph` 直接调用 `s.neo4jClient.ReadCodeDisplayProjection` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
