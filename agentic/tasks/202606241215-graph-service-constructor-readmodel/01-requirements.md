# 需求分析

## 背景

前序切片已经把 Graph HTTP module 的读图能力逐步收口到 `ReadModel` seam，并在 API router 与 worker 两个 composition root 中显式注入 `readmodel.NewNeo4j` adapter。当前 `pkg/api/graph.Service` 仍在构造函数和结构体字段上保留 `neo4jClient`，但查询行为已经不再直接使用它。

## 目标

- 删除 Graph module interface 中已经无行为价值的 Neo4j client 参数和字段。
- 让 `graph.NewService` 的 interface 只表达 Graph module 真实需要的依赖：Postgres、Graph 配置与可选生成配置。
- 保持 readmodel adapter 由 composition root 通过 `.WithReadModel(...)` 显式注入。

## 非目标

- 不修改 `pkg/api/router.Router` 自身持有 Neo4j client 的方式；router 仍需要它用于 observability、RAG pipeline、健康检查等其他 module。
- 不清理 worker 中 artifact、lexicon、RAG 等其他 Neo4j 直连路径。
- 不修改 Graph readmodel reader 的具体实现。
- 不处理 Dependabot 安全告警。

## 用户故事

作为开发期维护者，我希望 Graph module 的 constructor 不再要求调用方传入一个它不使用的 Neo4j client，这样调用方看见的 interface 能真实表达依赖，后续继续收口 Neo4j 直连路径时也不会被假依赖误导。

## 输入输出

- 输入：当前 `graph.NewService(db, neo4jClient, cfg, ...)` 构造签名与所有调用点。
- 输出：新的 `graph.NewService(db, cfg, ...)` 构造签名，以及所有调用点同步更新。

## 影响范围

- `pkg/api/graph/service.go`
- `pkg/api/router.go`
- `cmd/worker/main.go`
- `pkg/api/graph/*_test.go`
- 本任务文档目录：`agentic/tasks/202606241215-graph-service-constructor-readmodel/`

## 约束

- 必须先保留 `ReadModel` seam，不把 Neo4j adapter 重新塞回 `NewService`。
- 变更应是 constructor interface 收口，不夹带业务行为改动。
- 所有测试调用点必须同步更新，不能靠兼容重载保留旧参数。

## 风险

- 中低风险。主要风险是调用点较多，机械替换遗漏会导致编译失败。
- 如果某处隐藏依赖了 `Service.neo4jClient`，删除字段会直接暴露编译错误；本次应通过 `rg` 与 `go test` 验证。

## 验收

- `pkg/api/graph.Service` 不再包含 `neo4jClient` 字段。
- `graph.NewService` 不再接收 `*neo4j.Client` 参数。
- 所有调用点不再传入 Neo4j client 给 Graph module constructor。
- `go test -count=1 ./pkg/api/graph` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/worker ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
