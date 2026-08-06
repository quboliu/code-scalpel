# 05 交付总结

本任务完成了 Agent 质量分析 Graph tools 的 readmodel seam 收口。`detect_write_conflicts`、`get_complexity_report`、`detect_dead_code`、`get_goroutine_launches` 不再直接依赖 `*neo4j.Client`，改为依赖 `query.QualityReader`。生产路径通过 `neo4jstore.QualityAdapter` 委托既有 Neo4j client，测试路径通过 `memstore.QualityFake` 验证参数透传、返回值和未配置错误。

## 1. 交付内容

- 新增 `query.QualityReader` 及 query-owned DTO：`WriteConflict`、`GoroutineLaunch`。
- 新增 `neo4jstore.QualityAdapter`，将 Neo4j DTO 显式映射到 query DTO，并复用 `query.EntitySummary` 与 `query.HotspotEntry`。
- 新增 `memstore.QualityFake` 和 fake 行为测试。
- 扩展 `readmodel.Readers`、`Model.NewNeo4j()` 与 `Model.QualityReader()`。
- 扩展 Agent tools 的 `GraphReadModel` Interface，并在注册器里注入质量分析 reader。
- 迁移 `quality.go` 四个工具到 quality reader。
- 新增 Agent tool 执行测试，覆盖四个工具和 reader 未配置错误。

## 2. 验证结果

- `rg -n "neo4j|neo4jclient|Client \*neo4j|Client:" pkg/agent/tools/quality.go`: 通过，退出码 1，无匹配。
- `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel`: 通过。
- `go test -count=1 ./pkg/agent/... ./pkg/api/...`: 通过。
- `go build ./cmd/server`: 通过。
- `git diff --check`: 通过。

## 3. 闭环结论

本切片已闭环。质量分析工具的 Interface 现在位于 `pkg/graph/query`，生产与测试各有一个 Adapter，符合「两个 Adapter 形成真实 seam」的目标。剩余直接依赖 Neo4j 的 Agent graph tool 集中在 `search.go`，下一步应继续迁移实体搜索工具，并清理注册器里的 client 注入。
