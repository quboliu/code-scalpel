# 需求分析

## 背景

前序切片已经把 Graph HTTP 与 RAG 的读侧依赖逐步收口到 readmodel/query seam。继续审计 agent runtime 时发现 `pkg/agent.Neo4jToolExecutor` 已经不再直接执行 Neo4j 查询：它只持有 `ToolRegistry` 并按 tool name dispatch，但 constructor 仍要求传入 Neo4j client 与 file provider，类型名和注释也继续暗示它是 Neo4j-backed executor。

## 目标

- 删除 agent executor 层对 Neo4j client 与 file provider 的假依赖。
- 将 executor 命名收口为 registry-backed executor，准确表达它的 interface。
- 让 `Engine` 从通用 registry-provider capability 获取 `ToolRegistry`，不再 type assert 到 `Neo4jToolExecutor`。
- 保持具体 graph tools 当前行为不变，后续再逐个 family 迁入 query seam。

## 非目标

- 不迁移 `pkg/agent/tools` 中具体 graph tool 的 `*neo4j.Client` 字段。
- 不修改 tool 名称、tool 参数 schema 或 tool 执行行为。
- 不重构 agent loop、conversation memory、routine runtime。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护者，我希望 agent executor 的 interface 只表达“执行 registry 中的 tool”，而不是要求调用方传入它不使用的 Neo4j client，这样后续迁具体 graph tools 时不会被 executor 层的假依赖误导。

## 输入输出

- 输入：当前 `NewNeo4jToolExecutor(client, fileProvider)` 与 engine 对 `*Neo4jToolExecutor` 的特殊识别。
- 输出：新的 registry-backed executor constructor，agent runtime 不再把 Neo4j client 传给 executor。

## 影响范围

- `pkg/agent/executor.go`
- `pkg/agent/engine.go`
- `pkg/agent/composite_executor.go`
- `pkg/agent/types.go`
- `pkg/api/agent_runtime_builder.go`
- 相关测试与本任务文档目录。

## 约束

- 保持 `ToolExecutor` / `TypedToolExecutor` 对外行为不变。
- 保持 `ToolRegistry` 已注册 tool 集合不变。
- 具体 graph tools 仍按当前方式由 `RegisterGraphTools` 注册。

## 风险

- 风险较低。主要风险是仍有代码引用旧类型名或旧 constructor。
- 如果 engine 不能拿到 executor 的 registry，tool scope 会退化为空 registry；需要测试覆盖。

## 验收

- `pkg/agent/executor.go` 不再 import `pkg/graph/neo4j`。
- `pkg/api/agent_runtime_builder.go` 不再调用 `NewNeo4jToolExecutor(r.neo4jClient, ...)`。
- `Engine` 通过通用 `Registry() *ToolRegistry` capability 获取 registry。
- `go test -count=1 ./pkg/agent ./pkg/agent/tools ./pkg/api` 通过。
- `go build ./cmd/server` 通过。
