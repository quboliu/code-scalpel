# 05 交付总结

- **task-id**：202607051720-graph-seam-closure
- **闭环状态**：已闭环

本任务按 5 个切片完成图存储 seam 收口：新增 Flow / TypeSurface reader 与 Neo4j adapter，并注册进 `readmodel.NewNeo4j`；`generation`、`artifact`、`lexicon`、`graphtest`、迁移脚本均改为消费者侧本地窄接口；MCP 21 个读调用改经 readmodel getter 接口，`cmd/mcp` 在 composition root 构造 `readmodel.NewNeo4j(client)`；Raw Cypher 入口改走 `RawReader()`；`pkg/graph/neo4j` 包注释补充跨包消费者必须走接口的约束。

额外修正 `pkg/api/graph/graph_explorer_handler_test.go` 中过期的 `NewRateLimiter` 测试调用，使 `go vet ./pkg/...` 可完成；该改动只影响测试构造参数，不改变生产路径。

验证已完成：`go build ./...`、`go vet ./pkg/...`、指定包 `go test` 全部通过。最终 grep 证明跨包具体 `*neo4j.Client` 类型引用只剩 `cmd/worker`、`readmodel.NewNeo4j` 与 `neo4jstore` adapter 白名单位置；未执行 Docker，未 commit，未 push。

## 组长 review 与 haiku 对账结论（2026-07-05）

- **设计基线修正**：03-design 把 `CouplingReport` 归入 QualityReader 属基线记忆错误。既有 seam 事实上把它定义在 **DependencyReader**（`dependency.go:40`，本任务之前即如此）。codex 用 `DependencyReader().CouplingReport` 是**正确**的——用的是真实存在的 reader 方法；QualityReader 从无此方法。
- **行为等价核实（组长亲验）**：adapter `DependencyAdapter.CouplingReport` 委托到同一个 `client.GetCouplingReport`（参数仅 projectID，与旧 MCP 调用一致）；返回 `query.CouplingInfo` 与旧 `neo4j.CouplingInfo` **JSON tag 逐字段一致**（package_path/afferent_coupling/efferent_coupling/instability）——MCP 对外 JSON 零变化。代表性用例 `CallerInfo` 同样逐字段一致。
- **haiku 机械对账**：21 处方法替换的参数个数/顺序/数值、返回 JSON 形状、错误处理路径全部一致，无遗漏直调、无错映射（除上述基线记错的非问题）。
- **cosmetic 遗留（接受不改）**：`get_coupling_report` 工具注册在 `registerQualityTools()` 却调 DependencyReader——纯组织性瑕疵，行为无差。移动注册分组会 churn 且有回归风险、零收益，故接受现状（耦合度指标在质量/依赖两种语境下都合理）。

## 验证结果补充（组长复跑）

- `go build ./...` exit 0；`go vet ./pkg/mcp ./pkg/artifact ./pkg/generation ./pkg/lexicon` 干净；
- `go test ./pkg/graph/... ./pkg/artifact/... ./pkg/lexicon/... ./pkg/mcp/... ./tests/graphtest/...` 全绿；
- 跨包 `*neo4j.Client` 白名单 grep 零逃逸。

## 遗留交接

- 分片路由层（Phase 1 P1-5）：现只需实现「20+2 reader 集合 + worker 写接口 + embeddingStore + transactor 逃生口」即可整体替换 Client——本任务已把全部跨包消费者钉在这组接口上；
- `ExecuteRead/ExecuteWrite` 事务逃生口仍是最宽的接口面（lexicon/graphtest/migrate 用），分片时需为其设计路由语义（跨 shard 裸 Cypher 是分片的天然难点，届时评估收窄）。
