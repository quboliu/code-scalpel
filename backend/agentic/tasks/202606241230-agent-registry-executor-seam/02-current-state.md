# 现状分析

## 当前实现位置

- executor：`pkg/agent/executor.go`
- engine registry 获取：`pkg/agent/engine.go`
- agent runtime composition root：`pkg/api/agent_runtime_builder.go`
- graph tool 注册：`pkg/agent/tools/register.go`

## 关键路径

1. `registerAgentRuntime` 先创建 `registry := agent.NewToolRegistry()`。
2. `RegisterGraphTools` 与其他 tool registration 函数把 tool 注册进同一个 registry。
3. `agent.NewNeo4jToolExecutor(r.neo4jClient, deps.filesService)` 创建 executor。
4. `neo4jExecutor.SetRegistry(registry)` 把真实 registry 塞回 executor。
5. `Engine` 在 `NewEngineWithRegistry` 里通过 `executor.(*Neo4jToolExecutor)` type assertion 拿到 registry。

## 已知问题

- `Neo4jToolExecutor.client` 与 `fileProvider` 字段没有被读取。
- constructor 参数 `client` 与 `fileProvider` 只是历史残留，真实 tool 依赖已在注册具体 tool 时注入。
- `Engine` 通过具体类型 `*Neo4jToolExecutor` 拿 registry，和 executor 的真实 capability 耦合过紧。
- `ToolExecutor` 注释仍说真实实现 delegate 到 `neo4jclient.Client`，与当前 registry executor 不一致。

## 影响上下游

- 上游 composition root 可以直接用已有 registry 构造 executor。
- 下游 agent loop 仍通过 `ToolExecutor` / `TypedToolExecutor` 执行工具，不需要知道 executor 类型。
- 具体 graph tools 仍直接依赖 Neo4j client，本切片不改变。

## deletion test

删除 executor 中的 Neo4j client 与 file provider 后，复杂度不会出现在调用方或 agent loop；因为 executor 只需要 registry。真实图谱依赖仍在具体 graph tool adapter 上，后续迁移应在那里处理。
