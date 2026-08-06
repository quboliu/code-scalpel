# 方案设计：专用 SnapshotReader 并删除旧 AnalysisReader

## 候选方案

### 方案 A：保留 AnalysisReader，只改注释

- 优点：改动最小。
- 缺点：旧名称继续存在，和前序角色化 readmodel seam 的方向冲突，不能真正完成 analysis legacy facade 的退场。

### 方案 B：新增 SnapshotReader，迁移 endpoint 后删除 AnalysisReader

- 优点：职责命名准确，旧兼容层彻底移除；生产 wiring 和测试 fake 都和实际 endpoint 对齐。
- 缺点：需要同步调整 service/readmodel interface 和测试 helper。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `pkg/graph/query` 新增 `SnapshotReader`。
2. 在 `neo4jstore` 新增 `SnapshotAdapter`，委派给既有 `neo4j.Client` snapshot 方法。
3. 在 `memstore` 新增 `SnapshotFake`，记录 `ListSnapshots` 和 `SnapshotDiff` 调用参数。
4. `readmodel.Model` 的 `Readers`、`NewNeo4j` 和 accessor 改用 `SnapshotReader`。
5. `graph.Service` 的字段、`ReadModel` interface 和 `WithReadModel` 改用 `SnapshotReader`。
6. `analysis_handler.go` 的 snapshot endpoint 改用 `resolveSnapshotProject`。
7. 删除旧 `AnalysisReader`、`AnalysisAdapter`、`AnalysisFake` 和对应测试。
8. 更新 service/readmodel/API 注入测试。

## 变更点

- 新增：
  - `pkg/graph/query/snapshot.go`
  - `pkg/graph/query/neo4jstore/snapshot_adapter.go`
  - `pkg/graph/query/memstore/snapshot_fake.go`
  - `pkg/graph/query/memstore/snapshot_fake_test.go`
- 修改：
  - `pkg/api/graph/service.go`
  - `pkg/api/graph/service_readmodel_test.go`
  - `pkg/api/graph/analysis_handler.go`
  - `pkg/api/graph/analysis_readmodel_test.go`
  - `pkg/graph/readmodel/model.go`
  - `pkg/graph/readmodel/model_test.go`
- 删除：
  - `pkg/graph/query/analysis.go`
  - `pkg/graph/query/neo4jstore/analysis_adapter.go`
  - `pkg/graph/query/memstore/analysis_fake.go`
  - `pkg/graph/query/memstore/analysis_fake_test.go`

## 接口与数据结构

- `query.SnapshotReader` 暴露：
  - `ListSnapshots(ctx, projectID)`
  - `SnapshotDiff(ctx, projectID, oldTime, newTime)`
- 为降低本切片风险，返回 DTO 仍沿用现有 `neo4j.Snapshot` 和 `neo4j.SnapshotDiff`。DTO ownership 后续可单独处理。

## 兼容性

- HTTP 路由不变。
- 查询参数不变。
- JSON 响应结构不变。
- Neo4j 查询实现不变。

## 回滚方案

若验证失败，可回滚本 commit，恢复旧 `AnalysisReader` wiring。由于本切片不修改数据和外部 API，回滚不涉及数据库或客户端迁移。

## 验证方案

- 静态搜索确认旧 interface 和旧 fake 无剩余引用。
- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
