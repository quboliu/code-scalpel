# 方案设计：QA subgraph reader seam 扩展

## 候选方案

### 方案 A：新增 QAReader

做法：为 QA 单独建立 reader，包含 `SubgraphByEntityIDs`、`SubgraphByNames`、未来 `GraphSchema`。

优点：QA 调用方语义明确。

缺点：`SubgraphByEntityIDs` / `SubgraphByNames` 返回的是通用 `GraphData`，不只服务 QA；新增 QAReader 会和已有 GraphBrowseReader 重叠。`GraphSchema` 也不一定和 subgraph browse 是同一类能力，强行放一起会让 Interface 变浅。

### 方案 B：扩展现有 GraphBrowseReader

做法：在 `query.GraphBrowseReader` 上新增：

```go
SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*neo4jclient.GraphData, error)
SubgraphByNames(ctx context.Context, projectID string, names []string) (*neo4jclient.GraphData, error)
```

生产 Adapter 委托现有 Neo4j client，fake 增加 fixture 与入参记录。

优点：project graph、package graph、subgraph 都是 Graph browse 读取能力，集中在同一个 Interface 更有 locality；已有 production/fake 两个 Adapter，使 seam 是真实的。

缺点：`GraphBrowseReader` 继续引用 Neo4j DTO。

## 最终方案

采用方案 B。本切片只扩展 `GraphBrowseReader`，不新增 QA 专用 Interface。

## 变更点

- `pkg/graph/query/graph_browse.go`
  - 新增 `SubgraphByEntityIDs` 和 `SubgraphByNames`。
- `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
  - 实现两个新方法，委托 Neo4j client。
- `pkg/graph/query/memstore/graph_browse_fake.go`
  - 增加 subgraph fixtures、errors、keys 和调用记录。
- `pkg/api/graph/unified_qa.go`
  - `relayUnifiedQAEvents` 用 `s.browseReader.SubgraphByEntityIDs` 注入 `qaPanels.subgraph`。
- `pkg/api/graph/unified_qa_panels.go`
  - 更新注释，使 subgraph fetcher 不再绑定 Neo4j client 语义。
- `pkg/api/graph/service.go`
  - `enrichResponseWithGraph` 用 `s.browseReader.SubgraphByNames`。
- 测试
  - 扩展 GraphBrowseFake 测试。
  - 新增 Service 注入 browse reader 的 QA subgraph 测试。

## Interface 与数据结构变更

- 内部 Go Interface `query.GraphBrowseReader` 增加两个方法。
- 无 HTTP/SSE contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

生产 `readmodel.NewNeo4j` 已创建 `GraphBrowseAdapter`，扩展 Adapter 后生产路径继续可用。未注入 `browseReader` 时，QA enrichment 保持 best-effort no-op，不阻断 answer / done 事件。

## 回滚方案

回滚本提交即可恢复 service 直接调用 `s.neo4jClient.GetSubgraphByEntityIDs` / `GetSubgraphByNames` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
