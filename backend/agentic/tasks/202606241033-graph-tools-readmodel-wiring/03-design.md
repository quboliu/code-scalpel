# 方案设计：agent graph tools 依赖 readmodel Interface

## 候选方案

### 方案 A：让 `pkg/agent/tools` 直接 import `pkg/graph/readmodel`

做法：`RegisterGraphTools` 接收 `*readmodel.Model`。

优点：改动直接，调用清楚。

缺点：agent tools 会依赖具体 readmodel Module，不利于测试假件和后续 readmodel 形态调整。

### 方案 B：在 `pkg/agent/tools` 定义最小 `GraphReadModel` Interface

做法：`pkg/agent/tools` 只定义自己需要的 Interface：

- `InsightReader() query.InsightReader`
- `TraversalReader() query.TraversalReader`
- `RawReader() query.RawReader`

`pkg/graph/readmodel.Model` 自然满足该 Interface。注册测试用 fake readmodel。

优点：agent tools 只知道 role-shaped query Interfaces，不知道 readmodel 具体实现；测试更容易用 fake。

缺点：`RegisterGraphTools` 签名需要变化。

## 最终方案

采用方案 B。

## 变更点

- 扩展 `pkg/graph/readmodel.Model`：
  - 新增 `Readers` struct。
  - 新增 `NewWithReaders(readers Readers)`。
  - `New(search)` 保持兼容，用于 Search-only 构造。
  - `NewNeo4j(client)` 创建 Search/Insight/Traversal/Raw readers。
  - 新增 `InsightReader()`、`TraversalReader()`、`RawReader()`。
- 修改 `pkg/agent/tools.RegisterGraphTools`：
  - 签名增加 `readModel GraphReadModel`。
  - advanced graph tools 从 `readModel` 获取 readers。
  - 移除 `neo4jstore` import。
- 修改 API runtime wiring：
  - `agentRuntimeDeps` 增加 `graphReadModel agenttools.GraphReadModel`。
  - router 将已有 `graphReadModel` 传入 agent runtime。
- 修改 register tests：
  - 使用 memstore fake readers 构造 fake readmodel。
  - 保持工具数量和 ToolDefinition shape 断言不变。

## Interface 与数据结构变更

- 内部 Go 函数 `RegisterGraphTools` 与 `RegisterAll` 签名变化。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`RegisterGraphTools` 与 `RegisterAll` 当前只在仓库内部调用，可同步迁移。工具公开名称、参数、分类、只读/并发安全声明保持不变。

## 回滚方案

如验证失败，回滚本提交即可恢复为 `RegisterGraphTools` 内部直接构造 `neo4jstore` Adapter 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/readmodel ./pkg/agent/tools ./pkg/api`
- `go test ./pkg/agent/... ./pkg/api/...`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `git diff --check`
