# 方案设计：SnapshotReader 使用 query-owned DTO

## 候选方案

### 方案 A：继续使用 Neo4j DTO

- 优点：无代码改动。
- 缺点：seam 仍然浅，Interface 继续暴露 storage DTO；测试和 handler 的知识面不收敛。

### 方案 B：在 query 层定义 Snapshot DTO，并在 Neo4j adapter 映射

- 优点：`SnapshotReader` Interface 与 storage implementation 解耦；fake 和 handler 测试只依赖 query seam；后续替换 storage 或迁移 Neo4j DTO 更集中。
- 缺点：需要少量字段映射函数。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `pkg/graph/query/snapshot.go` 定义：
   - `Snapshot`
   - `SnapshotDiffEntry`
   - `SnapshotDiff`
2. `SnapshotReader` 方法返回 query DTO。
3. `neo4jstore.SnapshotAdapter` 调用 Neo4j client 后映射 DTO。
4. `memstore.SnapshotFake` 改为 query DTO。
5. `snapshot_fake_test.go` 和 `analysis_readmodel_test.go` 改用 query DTO。
6. 静态搜索确认 query/memstore/API snapshot 测试不再使用 Neo4j snapshot DTO。

## 变更点

- 修改：
  - `pkg/graph/query/snapshot.go`
  - `pkg/graph/query/neo4jstore/snapshot_adapter.go`
  - `pkg/graph/query/memstore/snapshot_fake.go`
  - `pkg/graph/query/memstore/snapshot_fake_test.go`
  - `pkg/api/graph/analysis_readmodel_test.go`
- 新增：
  - 本任务目录下 `04-verification.md` 和 `05-delivery.md`

## 接口与数据结构

query DTO 字段和 JSON tag 与现有 Neo4j DTO 保持一致：

- `Snapshot`
- `SnapshotDiffEntry`
- `SnapshotDiff`

## 兼容性

- JSON tag 不变，所以 HTTP 响应兼容。
- handler 逻辑不变，仍设置请求传入的 `old_snapshot_id` / `new_snapshot_id`。
- Neo4j persistence DTO 不变。

## 回滚方案

如验证失败，回滚本 commit 即可恢复 `SnapshotReader` 直接返回 Neo4j DTO。此切片不涉及数据库迁移。

## 验证方案

- 静态搜索确认 `query/snapshot.go` 与 `memstore/snapshot_fake*.go` 不再 import Neo4j。
- 静态搜索确认 API snapshot route tests 改用 query DTO。
- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
