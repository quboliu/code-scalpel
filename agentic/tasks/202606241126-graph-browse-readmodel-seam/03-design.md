# 方案设计：Graph browse reader seam

## 候选方案

### 方案 A：分别新增 ProjectGraphReader、LayoutReader、PackageGraphReader

做法：每个 legacy browse 方法一个 Interface。

优点：每个 Interface 很窄。

缺点：这四个入口都属于同一 legacy browse 表面，拆得太细会增加 wiring 噪音；每个 Interface 只有一个方法，Depth 不高。

### 方案 B：新增 GraphBrowseReader

做法：

```go
type GraphBrowseReader interface {
    ProjectGraph(ctx, projectID string, maxNodes int) (*neo4jclient.GraphData, error)
    LayoutCommunities(ctx, projectID string) (*neo4jclient.LayoutCommunitiesData, error)
    PackageGraph(ctx, projectID string) (*neo4jclient.PackageGraphData, error)
    PackageStructure(ctx, projectID, packageName string) (*neo4jclient.PackageStructureData, error)
}
```

生产 `neo4jstore.GraphBrowseAdapter` 委托 Neo4j client，测试使用 `memstore.GraphBrowseFake`。

优点：Interface 按“图谱浏览读模型”角色聚合，减少 wiring 噪音；四条 service path 都可通过一个 fake reader 覆盖；后续 DTO 归属清理集中在一个 seam。

缺点：Interface 稍宽，包含 legacy project/package/layout 三类 browse 读取。

## 最终方案

采用方案 B。它比四个单方法 Interface 更有 Leverage，也符合这四个入口作为同一 legacy browse 表面的实际使用方式。

## 变更点

- `pkg/graph/query/graph_browse.go`
  - 新增 `GraphBrowseReader`。
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
  - 新增生产 Adapter。
- `pkg/graph/query/memstore/graph_browse_fake.go`
  - 新增 fake reader，支持按 project / maxNodes / packageName 返回数据或 error。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `GraphBrowse query.GraphBrowseReader`。
  - `NewNeo4j` 装配 `neo4jstore.NewGraphBrowseAdapter(client)`。
  - 新增 `GraphBrowseReader()`。
- `pkg/api/graph/service.go`
  - `Service` 增加 `graphBrowseReader`。
  - `ReadModel` Interface 增加 `GraphBrowseReader()`。
  - `WithReadModel` 注入。
  - 四个 legacy browse 方法改为使用 `graphBrowseReader`。
- 测试
  - readmodel wiring 测试覆盖 GraphBrowseReader。
  - memstore fake 测试覆盖四类读取。
  - service path 测试覆盖四个方法。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.GraphBrowseReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`NewService` 签名不变；生产 `NewService` 仍通过 `readmodel.NewNeo4j(neo4jClient)` 装配 readers。未注入 reader 时，四个 browse 方法返回 `ErrGraphReadModelNotConfigured`。

## 回滚方案

回滚本提交即可恢复四个 legacy browse 方法直接调用 `s.neo4jClient` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
