# 现状分析：Analysis API readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/analysis_handler.go`
  - 定义 `/graph/analysis/*` 的全部 handler。
  - `resolveProject` 校验 user id、解析 project id、读取 `h.service.neo4jClient`。
  - 每个 handler 通过返回的 `*neo4j.Client` 调用对应 read 方法。
- `pkg/graph/neo4j/analysis.go`
  - 定义 analysis DTO 与查询实现，例如 `PackageSummary`、`EntitySummary`、`ImpactReport`、`CallPath`、`GetCallers`、`GetComplexityReport` 等。
- `pkg/graph/neo4j/snapshot.go`
  - 定义 `Snapshot`、`SnapshotDiff`、`ListSnapshots`、`GetSnapshotDiff`。
- `pkg/graph/readmodel/model.go`
  - 已装配多个 readmodel Interface，但尚无 analysis reader。

## Analysis route 范围

当前 analysis handler 覆盖：

- Navigation：packages、package contents、entity detail、file declarations
- Dependency：imports、transitive deps、circular deps
- Call chain：callers、callees、call path、call hotspots
- Impact：impact
- Interface & Type：implementations、interfaces-of
- Data flow：field-access、write-conflicts
- Quality：complexity、dead-code、coupling
- Concurrency：goroutines
- Snapshots：snapshots、snapshots diff

## 关键路径

以 `/graph/analysis/packages` 为例：

1. auth middleware 注入 user id。
2. handler 调用 `resolveProject`。
3. `resolveProject` 解析 `:id` 并读取 `h.service.neo4jClient`。
4. handler 读取 query 参数。
5. handler 调用 `client.ListPackages(ctx, projectID, filter)`。
6. handler 返回 JSON 或 500。

## 已知问题

- HTTP handler 直接持有 Neo4j client，seam 位置过低。
- `resolveProject` 名义上是 project resolver，实际上还承担 storage client resolver。
- 这组 route 无法用 fake readmodel 覆盖，测试只能避开或需要真实 Neo4j。
- 与前面已收口的 Graph service readmodel 方向不一致。

## 影响上下游

- 上游：router composition root 已创建 `readmodel.NewNeo4j` 并注入 Graph service。
- 中游：`/projects/:id/graph/analysis/*` routes。
- 下游：前端 analysis panels、agent tools 可能调用这些 HTTP route。
- 外部 contract：route、query 参数、JSON shape 不应变化。

## 当前可用测试

- Graph service/readmodel 测试已覆盖其他 reader 注入。
- analysis handler 目前没有 fake reader route test。
- 需要新增至少两个 handler 层测试：
  - 注入 fake reader 后 `/analysis/packages` 返回 fixture。
  - 未注入 reader 时返回 503。
