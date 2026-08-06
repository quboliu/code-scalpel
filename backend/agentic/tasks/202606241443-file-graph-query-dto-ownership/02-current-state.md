# 现状分析：FileGraphReader 仍泄漏 Neo4j DTO

## 当前实现位置

- `pkg/graph/query/file_graph.go` 定义 `FileGraphReader`，返回 `*neo4j.FileGraphResult`。
- `pkg/graph/query/neo4jstore/file_graph_adapter.go` 直接返回 `neo4j.Client.GetFileGraph` 的结果，没有映射层。
- `pkg/graph/query/memstore/file_graph_fake.go` 和测试直接使用 Neo4j FileGraph DTO。
- `pkg/api/graph/file_graph_readmodel_test.go` 使用 Neo4j FileGraph DTO 构造 fake 返回值。
- `pkg/api/graph/dto.go` 的 `FileGraphResponse` 直接使用 `neo4j.FileGraphNode` 和 `neo4j.FileGraphEdge`。

## 关键路径

1. `Handler.GetFileGraph`
2. `Service.GetFileGraph`
3. `query.FileGraphReader`
4. `neo4jstore.FileGraphAdapter` 或 `memstore.FileGraphFake`
5. `neo4j.Client.GetFileGraph`

## 已知问题

- `FileGraphReader` 的 Interface 需要调用方知道 Neo4j DTO，Interface 泄漏 implementation。
- API response 的 node/edge 字段类型也来自 Neo4j 包，导致 HTTP 层被 storage DTO 牵引。
- FileGraph seam 只有一个方法，适合在本轮单独收口，不必与更大的 GraphBrowse seam 混在一起。

## 影响上下游

- 上游：Graph HTTP service 继续依赖 `query.FileGraphReader`。
- 下游：Neo4j adapter 需要承担 DTO 映射。
- 外部：HTTP JSON schema 不变。

## 搜索证据

`rg -n "type FileGraphResult|type FileGraphNode|type FileGraphEdge|GetFileGraph|FileGraph\\(" pkg/graph/neo4j pkg/api/graph pkg/graph/query --glob '*.go'` 显示 FileGraph DTO 泄漏点集中在：

- `pkg/graph/query/file_graph.go`
- `pkg/graph/query/memstore/file_graph_fake.go`
- `pkg/graph/query/memstore/file_graph_fake_test.go`
- `pkg/api/graph/file_graph_readmodel_test.go`
- `pkg/api/graph/dto.go`
- `pkg/graph/query/neo4jstore/file_graph_adapter.go`

其中 `neo4jstore` adapter 是合理保留点，其余应迁移到 query DTO。
