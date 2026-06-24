# 现状分析

## 当前实现位置

- Graph module constructor：`pkg/api/graph/service.go`
- API composition root：`pkg/api/router.go`
- worker composition root：`cmd/worker/main.go`
- Graph module 测试：`pkg/api/graph/*_test.go`

## 关键路径

1. `ReadModel` interface 在 `pkg/api/graph/service.go` 中声明，提供 Raw、Insights、CFG、Code display、Map Geo、Knowledge、Catalog、File Graph、Browse、Schema、Analysis 等 reader。
2. API router 创建 `graphReadModel := readmodel.NewNeo4j(r.neo4jClient)`，再调用 `graph.NewService(...).WithReadModel(graphReadModel)`。
3. worker 创建 `graphReadModel := readmodel.NewNeo4j(neo4j)`，再调用 `graphapi.NewService(...).WithReadModel(graphReadModel)`。
4. `Service.neo4jClient` 当前只在字段、constructor 参数、constructor 字段赋值中出现，没有被 Graph module 的行为路径读取。

## 证据

- `rg -n "neo4jClient|NewService\\(|WithReadModel|readmodel.NewNeo4j|GraphReadModel|GraphReadModelNotConfigured" pkg/api/graph pkg/api/router.go cmd/worker/main.go cmd/server/main.go`
- `rg -n "graph\\.NewService|graphapi\\.NewService|NewService\\(.*cfg\\.Graph|NewService\\(.*Graph" --glob '*.go'`

## 已知问题

- `graph.NewService` 的 interface 暴露了一个已经不参与实现行为的 Neo4j 参数。
- 调用方必须知道并传入一个 Graph module 实际不使用的依赖，降低 module depth。
- 测试中大量 `NewService(db, nil, config.GraphConfig{})` 的 `nil` 参数已经成为无意义占位。

## 影响上下游

- 上游 composition root 仍负责创建 Neo4j client 与 readmodel adapter。
- 下游 Graph HTTP handler 与 worker `InsightsPrebuilder` interface 不变。
- 读图能力继续通过 `ReadModel` seam 进入 Graph module。

## deletion test

删除 `neo4jClient` 字段和 constructor 参数后，相关复杂度不会在调用方重现；调用方反而少传一个假依赖。真实的 Neo4j adapter 复杂度已经集中在 `pkg/graph/readmodel`，并由 `.WithReadModel(...)` 显式装配。
