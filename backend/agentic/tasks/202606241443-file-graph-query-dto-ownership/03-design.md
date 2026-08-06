# 方案设计：FileGraphReader 使用 query-owned DTO

## 候选方案

### 方案 A：继续使用 Neo4j DTO

- 优点：无代码改动。
- 缺点：FileGraph seam 仍然浅，API DTO 和 fake 继续依赖 storage DTO；后续替换存储或移动 Neo4j DTO 时变更面偏大。

### 方案 B：在 query 层定义 FileGraph DTO，并在 Neo4j adapter 映射

- 优点：`FileGraphReader` Interface 与 storage implementation 解耦；fake、API DTO 和 API tests 只依赖 query seam；Neo4j DTO 变更集中在 adapter。
- 缺点：需要一组字段映射函数和 adapter 映射测试。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `pkg/graph/query/file_graph.go` 定义：
   - `FileGraphNode`
   - `FileGraphEdge`
   - `FileGraphResult`
2. `FileGraphReader` 返回 query DTO。
3. `neo4jstore.FileGraphAdapter` 调用 Neo4j client 后映射 DTO。
4. `memstore.FileGraphFake` 改为 query DTO。
5. `FileGraphResponse` node/edge 类型改为 query DTO。
6. `file_graph_fake_test.go` 和 `file_graph_readmodel_test.go` 改用 query DTO。
7. 新增 adapter 映射测试，锁住字段完整性。
8. 静态搜索确认 query/memstore/API file graph 测试不再使用 Neo4j FileGraph DTO。

## 变更点

- 修改：
  - `pkg/graph/query/file_graph.go`
  - `pkg/graph/query/neo4jstore/file_graph_adapter.go`
  - `pkg/graph/query/memstore/file_graph_fake.go`
  - `pkg/graph/query/memstore/file_graph_fake_test.go`
  - `pkg/api/graph/dto.go`
  - `pkg/api/graph/file_graph_readmodel_test.go`
- 新增：
  - `pkg/graph/query/neo4jstore/file_graph_adapter_test.go`
  - 本任务目录下 `04-verification.md` 和 `05-delivery.md`

## 接口与数据结构

query DTO 字段和 JSON tag 与现有 Neo4j DTO 保持一致：

- `FileGraphNode`
- `FileGraphEdge`
- `FileGraphResult`

## 兼容性

- HTTP route、query 参数、状态码和 JSON response 不变。
- Neo4j query implementation 不变。
- `Service.GetFileGraph` 仍以 `maxExternal=50` 调用 reader。

## 回滚方案

如验证失败，回滚本 commit 即可恢复 `FileGraphReader` 直接返回 Neo4j DTO。此切片不涉及数据库迁移。

## 验证方案

- 静态搜索确认 `query/file_graph.go`、`memstore/file_graph_fake*.go`、`api/graph/file_graph_readmodel_test.go` 不再 import Neo4j FileGraph DTO。
- 静态搜索确认 Neo4j FileGraph DTO 只留在 `neo4jstore` adapter 和 adapter 测试。
- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
