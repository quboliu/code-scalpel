# 方案设计

## 候选方案

### 方案 A：保留 `Neo4jToolExecutor` 名称，仅删除未用字段

优点：

- 改动最小。

缺点：

- 类型名继续误导维护者，以为 executor 本身依赖 Neo4j。
- 后续迁具体 graph tools 时仍容易把 executor 与 graph storage 混为一谈。

### 方案 B：引入 `RegistryToolExecutor`，由 registry 驱动执行

新增 `RegistryToolExecutor`，constructor 接收 `*ToolRegistry`；`Engine` 通过 `interface{ Registry() *ToolRegistry }` 获取 registry，不再关心具体 executor 类型。更新 composition root 用 `NewRegistryToolExecutor(registry)`。

优点：

- executor interface 表达真实职责。
- 删除 executor 层假依赖，降低调用方知识负担。
- engine 依赖 capability，而非具体类型。

缺点：

- 需要更新少量类型名和 constructor 调用点。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `pkg/agent/executor.go` 中把 `Neo4jToolExecutor` 改为 `RegistryToolExecutor`。
2. 删除 executor 的 `client`、`fileProvider` 字段和 Neo4j import。
3. 新增 `NewRegistryToolExecutor(registry *ToolRegistry)`，nil 时创建空 registry。
4. 更新 `Engine` registry 获取逻辑为 capability check。
5. 更新 `CompositeToolExecutor` 字段名与 constructor。
6. 更新 `pkg/api/agent_runtime_builder.go` 使用 `NewRegistryToolExecutor(registry)`。
7. 更新注释和测试引用。

## 接口与数据结构变更

- Go 内部 constructor 变更：`NewNeo4jToolExecutor` 替换为 `NewRegistryToolExecutor`。
- 无 HTTP route 变更。
- 无数据库结构变更。
- 无配置项变更。

## 兼容性

- 当前开发期内部 Go interface 可直接收口，不保留旧 constructor。
- `ToolExecutor` 与 `TypedToolExecutor` 行为不变。

## 回滚方案

如发现未覆盖的旧引用，可恢复旧类型/constructor 或增加短期 alias。但本次应通过 `rg` 与 `go test` 暴露遗漏。

## 验证方案

- `rg -n "NewNeo4jToolExecutor|Neo4jToolExecutor|pkg/graph/neo4j" pkg/agent pkg/api/agent_runtime_builder.go`
- `go test -count=1 ./pkg/agent ./pkg/agent/tools ./pkg/api`
- `go build ./cmd/server`
- `git diff --check`
