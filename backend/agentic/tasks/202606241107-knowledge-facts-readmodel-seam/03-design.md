# 方案设计：Knowledge facts reader seam

## 候选方案

### 方案 A：让 `neo4j.Client` 直接满足新 Interface

做法：在 `query` 中定义与 `GetProjectKnowledgeFacts` 同签名的 Interface，并在 `readmodel.NewNeo4j` 中直接注入 client。

优点：改动最小。

缺点：seam 仍暴露 Neo4j 方法名，Graph service 继续学习 Neo4j client 的读取语义；后续 DTO 迁移时 Locality 不够集中。

### 方案 B：定义 role-shaped KnowledgeReader + Adapter

做法：

```go
type KnowledgeReader interface {
    ReadKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error)
}
```

生产 `neo4jstore.KnowledgeAdapter` 内部委托 `GetProjectKnowledgeFacts`，测试使用 `memstore.KnowledgeFake`。

优点：调用方只知道要读取 KnowledgeGraph facts，不知道 Neo4j client 方法；两套 Adapter 让 seam 真实存在；后续 DTO 归属清理集中在 Adapter 和 query DTO。

缺点：本切片仍暂时引用 `neo4j.GraphData`，DTO 债务还没彻底消除。

## 最终方案

采用方案 B。

## 变更点

- `pkg/graph/query/knowledge.go`
  - 新增 `KnowledgeReader`。
- `pkg/graph/query/neo4jstore/knowledge_adapter.go`
  - 新增生产 Adapter，委托 `client.GetProjectKnowledgeFacts`。
- `pkg/graph/query/memstore/knowledge_fake.go`
  - 新增 fake reader，支持按 project 返回 facts 或 error。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `Knowledge query.KnowledgeReader`。
  - `NewNeo4j` 装配 `neo4jstore.NewKnowledgeAdapter(client)`。
  - 新增 `KnowledgeReader()`。
- `pkg/api/graph/service.go`
  - `Service` 增加 `knowledgeReader`。
  - `ReadModel` Interface 增加 `KnowledgeReader()`。
  - `WithReadModel` 注入。
- `pkg/api/graph/knowledge_graph.go`
  - producer-ready 判断改为 `knowledgeReader == nil`。
  - base graph facts 读取改为 `knowledgeReader.ReadKnowledgeFacts`。
- `pkg/api/graph/domain_graph.go`
  - producer-ready 判断改为 `knowledgeReader == nil`。
- 测试
  - readmodel wiring 测试覆盖 KnowledgeReader。
  - memstore fake 测试覆盖 project scoped facts。
  - service path 测试覆盖 injected KnowledgeReader 的成功路径。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.KnowledgeReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`NewService` 签名不变；生产 `NewService` 仍在内部用 `readmodel.NewNeo4j(neo4jClient)` 装配 readers。未注入 readmodel 或 reader nil 时，KnowledgeGraph / DomainGraph 仍返回 not available，由 handler 转为 204。

## 回滚方案

回滚本提交即可恢复 `knowledge_graph.go` 直接调用 `s.neo4jClient.GetProjectKnowledgeFacts` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
