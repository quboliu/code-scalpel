# 方案设计：Insights reader seam 扩展

## 候选方案

### 方案 A：新增单独 HTTPInsightsReader

做法：保留现有 `InsightReader` 不动，新增一个 service 专用 reader。

优点：影响现有 `InsightReader` 实现较少。

缺点：insight 概念被拆成两个 seam，调用方要知道 graph statistics 和 project insights/drilldown 的分裂；Locality 不好。

### 方案 B：扩展现有 InsightReader

做法：

```go
type InsightReader interface {
    GraphStatistics(ctx, projectID) (GraphStats, error)
    ProjectInsights(ctx, projectID string, limit int) (*neo4jclient.GraphInsights, error)
    InsightDrilldown(ctx, projectID string, selector neo4jclient.InsightSelector, limit int) (*neo4jclient.InsightDrilldown, error)
}
```

生产 `InsightAdapter` 委托 Neo4j client，`memstore.InsightFake` 扩展对应 fixtures。

优点：所有 insight 读取集中在同一个 Interface；已有 readmodel wiring 不需要新增 reader 字段；测试可通过一个 fake 覆盖 graph tools 与 HTTP insights。

缺点：`InsightReader` 暂时会引用 Neo4j DTO。

## 最终方案

采用方案 B。现有 `InsightReader` 是正确 seam，只是不够完整；扩展它比新增平行 seam 更符合 Locality。

## 变更点

- `pkg/graph/query/insight.go`
  - 扩展 `InsightReader`，新增 `ProjectInsights` 和 `InsightDrilldown`。
- `pkg/graph/query/neo4jstore/insight_adapter.go`
  - 实现两个新方法，委托 Neo4j client。
- `pkg/graph/query/memstore/insight_fake.go`
  - 增加 project insights / drilldown fixtures、error fixtures、limit 记录。
- `pkg/api/graph/service.go`
  - `StartBackgroundTasks` 用 `insightReader == nil` 判断。
  - `GetInsightDrilldown` 使用 `insightReader.InsightDrilldown`。
  - `buildInsightsSnapshot` 使用 `insightReader.ProjectInsights`。
- 测试
  - 扩展 memstore fake 测试。
  - 新增 service path 测试覆盖 project insights fallback 和 insight drilldown。

## Interface 与数据结构变更

- 内部 Go Interface `query.InsightReader` 增加两个方法。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

生产 `readmodel.NewNeo4j` 已装配 `InsightAdapter`，扩展 Adapter 即可。未注入 reader 时，fallback build 和 drilldown 返回 `ErrGraphReadModelNotConfigured`。

## 回滚方案

回滚本提交即可恢复 insight fallback/drilldown 直接调用 `s.neo4jClient` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
