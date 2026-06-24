# 现状分析：SnapshotReader 仍泄漏 Neo4j DTO

## 当前实现位置

- `pkg/graph/query/snapshot.go` 定义 `SnapshotReader`，但方法返回 `neo4jclient.Snapshot` 和 `neo4jclient.SnapshotDiff`。
- `pkg/graph/query/neo4jstore/snapshot_adapter.go` 直接返回 `neo4j.Client` 的结果，没有映射层。
- `pkg/graph/query/memstore/snapshot_fake.go` 的脚本函数和返回类型也直接使用 Neo4j DTO。
- `pkg/api/graph/analysis_readmodel_test.go` 的 snapshot 路由测试使用 Neo4j DTO 构造 fake 返回值和反序列化响应。

## 关键路径

1. `Handler.ListSnapshots` / `Handler.GetSnapshotDiff`
2. `query.SnapshotReader`
3. `neo4jstore.SnapshotAdapter` 或 `memstore.SnapshotFake`
4. `neo4j.Client.ListSnapshots` / `neo4j.Client.GetSnapshotDiff`

## 已知问题

- `SnapshotReader` seam 名义上属于 query 层，但 Interface 需要调用方知道 storage DTO。
- `memstore` fake 本应是 query seam 的测试 adapter，却仍 import storage 包。
- DTO ownership 和 storage implementation 绑定在一起，降低 locality；以后移动或替换 Neo4j DTO 会影响 Graph HTTP 测试。

## 影响上下游

- 上游：Graph HTTP handler 继续只依赖 `query.SnapshotReader`，行为不应变化。
- 下游：Neo4j adapter 需要承担 DTO 映射。
- 外部：HTTP JSON schema 不变。

## 搜索证据

`rg -n "neo4jclient\\.Snapshot|neo4jclient\\.SnapshotDiff|neo4j\\.Snapshot|neo4j\\.SnapshotDiff|query\\.Snapshot" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` 显示 Neo4j snapshot DTO 泄漏集中在：

- `pkg/graph/query/snapshot.go`
- `pkg/graph/query/memstore/snapshot_fake.go`
- `pkg/graph/query/memstore/snapshot_fake_test.go`
- `pkg/api/graph/analysis_readmodel_test.go`
- `pkg/graph/query/neo4jstore/snapshot_adapter.go`

其中 `neo4jstore` adapter 是合理保留点，其余应迁移到 query DTO。
