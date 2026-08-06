# 需求分析：FileGraph readmodel seam 收口

## 背景

Graph read-model 主线已经收口 Catalog、Knowledge facts、Map GeoJSON、Code Display、Raw/CFG 等读取路径。当前 `pkg/api/graph/service.go` 中 `GetFileGraph` 仍直接调用：

- `s.neo4jClient.GetFileGraph(ctx, projectID, filePath, 50)`

FileGraph 是文件局部子图读取面，返回某个 file 内部实体、内部关系，以及有限的一跳外部关系。它与 Catalog 的实体目录不同，也与 Graph Map 的 FileRegion 几何事实不同，适合独立成为一个 readmodel seam。

## 目标

- 新增 `query.FileGraphReader` seam，表达文件局部子图读取能力。
- 新增生产 `neo4jstore.FileGraphAdapter`，封装现有 Neo4j `GetFileGraph`。
- 新增 `memstore.FileGraphFake`，用于 service/readmodel 测试。
- 让 `pkg/graph/readmodel.Model` 暴露 `FileGraphReader()`。
- 让 `Service.GetFileGraph` 不再直接调用 `s.neo4jClient`。
- 保持 HTTP contract、`maxExternal=50`、handler 参数、DTO shape 不变。

## 非目标

- 不修改 `pkg/graph/neo4j/client.go` 中 `GetFileGraph` 的 Cypher 查询、路径匹配或 truncation 语义。
- 不迁移 Graph Map 的 `FileRegion` 几何模块。
- 不迁移 `GetProjectGraph`、package graph、layout communities、QA schema/enrichment 等其它直连点。
- 不迁移 `neo4j.FileGraphResult` DTO 归属。

## 用户故事

- 作为维护者，我希望文件局部子图读取走 readmodel seam，让 Graph service 只负责权限和 HTTP DTO 透传。
- 作为测试维护者，我希望可以用 fake FileGraphReader 验证 `GetFileGraph` service path，不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetFileGraph(ctx, projectID, filePath, maxExternal)`。
- 输出：`query.FileGraphReader` Interface、Neo4j production Adapter、memstore fake、readmodel/service 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/service.go`
- `pkg/api/graph/service_readmodel_test.go`
- 新增 FileGraph service path 测试

## 约束

- `maxExternal` 仍由 API service 传入 50，保持外部行为不变。
- API 层不新增 path trim/校验，handler 现有 missing path 校验保持不变。
- reader nil 时返回 `ErrGraphReadModelNotConfigured`。
- DTO 暂时仍来自 `pkg/graph/neo4j`。

## 风险

- `ReadModel` Interface 扩展会影响测试 fake。
- `FileGraphResponse` 当前直接透传 `neo4j.FileGraphNode` / `FileGraphEdge`，后续 DTO 迁移需要独立处理。
- 若生产 router 未注入 readmodel，FileGraph 会返回配置错误；当前 router 已统一注入 `readmodel.NewNeo4j`。

## 验收标准

- `pkg/api/graph/service.go` 中 `GetFileGraph` 不再调用 `s.neo4jClient.GetFileGraph`。
- `pkg/graph/readmodel.NewNeo4j` 暴露 `FileGraphReader`。
- `GetFileGraph` 可通过 fake FileGraphReader 验证 service path，并验证 `maxExternal=50`。
- 相关 Go 测试、server build、cmd build 通过。
