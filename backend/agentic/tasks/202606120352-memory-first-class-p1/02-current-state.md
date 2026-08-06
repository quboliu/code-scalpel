# 现状分析：M4 记忆一等化 P1

## 当前实现位置

- `pkg/agent/memory.go`：项目级文件存储，`MemoryStore` 接口包含 `Save/Search/List/ListAll/Delete/Touch`，实现为 `FileMemoryStore`，路径 `AGENT_MEMORY_PATH/<projectID>/*.json`。
- `pkg/agent/global_memory.go`：用户级全局文件存储，`GlobalMemoryStore` 路径为 `AGENT_MEMORY_PATH/global/<userID>/*.json`。
- `pkg/agent/tools/platform.go`：`recall_memory` / `save_memory` 只依赖 `GlobalMemoryStore`，固定 `UserID="global"`，没有真实 owner 或 project scope。
- `pkg/agent/tools/register_platform.go`：`PlatformDeps.GlobalMem` 注册 memory 工具。
- `pkg/api/router.go`：Cody 装配时 `agent.NewGlobalMemoryStore(r.cfg.Agent.MemoryBasePath)`，传给 platform tools 与 `NewCodyEngine`。
- `pkg/agent/engine.go`：初始化时如果 `MemoryEnabled`，使用 `NewFileMemoryStore` 作为 loop 的 `memoryStore`。
- `pkg/agent/round.go`：每轮前按项目 ID 搜索项目记忆，再用空项目 ID 搜索“global”记忆，并 `Touch` 命中项。
- `cmd/server/main.go`：启动时创建 `vector` extension、AutoMigrate 业务表，并对 `diagram_embeddings.vector` 做维度对齐。

## 关键路径

1. Server 启动创建基础设施和 router。
2. Router 构造 agent engine；engine 当前自动挂文件型 `MemoryStore`。
3. Router 为 Cody 注册平台工具；memory 工具当前挂 `GlobalMemoryStore`。
4. Agent loop 在问答前预取项目/全局记忆。
5. `save_memory` 写 JSON，`recall_memory` 读 JSON。

## 现有问题

- 记忆不是 PG 一等数据，无法索引、审计、检索和跨实例共享。
- 全局工具写入固定 `global` 用户，和真实登录用户脱钩。
- 用户级与项目级被两套文件存储割裂；Cody 工具不支持项目级。
- 没有 `confirmed`/`auto` 来源，也没有升格语义。
- 没有向量检索和关键词显式降级路径。
- JSON 导入没有启动期断言，迁移失败可能静默丢记忆。

## 上下游影响

- 上游：config 的 `Agent.MemoryBasePath` 仍用于旧 JSON 导入路径；embedding provider 复用 generation 侧 `EmbeddingProvider`。
- 下游：Agent loop、HTTP memory API 和 Cody tools 都应继续通过 `agent.MemoryStore` 或工具接口使用，不要求调用方理解 PG schema。
- 数据库：新增 `memories` 表后 AutoMigrate 与索引创建需要在启动期稳定执行。

## 已知约束

- 不运行 docker，因此不能靠真实 pgvector 集成栈验证。
- 不运行 git，因此不检查分支状态、不 commit、不 push。
