# 现状分析

## 当前实现位置

- API composition root：`pkg/api/router.go`
- worker composition root：`cmd/worker/main.go`
- Graph module：`pkg/api/graph/service.go`
- worker 后置钩子：`pkg/worker/worker.go`

## 关键路径

1. API router 中已创建 `graphReadModel := readmodel.NewNeo4j(r.neo4jClient)`。
2. API router 随后调用 `graph.NewService(...).WithReadModel(graphReadModel)`。
3. worker 中仍使用 `insightsPrebuilder := graphapi.NewService(db, neo4j, cfg.Graph)`。
4. worker 分析成功后，在 `triggerInsightsPrebuild` 中异步调用 `PrebuildProjectInsights`。
5. `PrebuildProjectInsights` 最终需要 Graph service 的 `insightReader`，缺少 readmodel 时会返回 `ErrGraphReadModelNotConfigured`。

## 已知问题

- API 与 worker 两个 composition root 的装配不一致。
- worker 的 insights prebuilder 只构造 Graph module，没有注入 readmodel adapter。
- 该问题不会阻断分析主流程，但会让分析后 insights 预热变成后台失败告警，并推迟到用户访问时才尝试生成快照。

## 影响上下游

- 上游：worker 的 Neo4j client 初始化流程不变。
- 下游：`pkg/worker` 的 `InsightsPrebuilder` interface 不变，仍只依赖 `PrebuildProjectInsights`。
- Graph readmodel adapter 复用 `pkg/graph/readmodel`，不新增 seam。

## 相关命令观察

- `rg -n "graphapi.NewService|graph.NewService|readmodel.NewNeo4j|WithReadModel" cmd/worker/main.go pkg/api/router.go cmd/server/main.go`
- `rg -n "PrebuildProjectInsights|insightsPrebuilder|insightsBuildOnSuccess|InsightsBuildOnSuccess" cmd/worker/main.go pkg/worker pkg/api/graph`
