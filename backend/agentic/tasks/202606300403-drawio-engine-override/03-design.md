# 03 方案设计

## 文档信息

- Task ID: 202606300403-drawio-engine-override
- 需求标题: DrawAgent 会话引擎强制覆盖工具参数
- 日期: 2026-06-30
- 负责人: Codex

## 1. 设计目标

- 会话 engine 成为 DrawAgent diagram tools 的服务端强制不变量。
- 强制机制覆盖 dispatcher 与 legacy executor 两条工具执行路径。
- 工具 Validate 与 Execute 使用同一个 effective engine。
- 不改变 SSE、HTTP、前端或数据库结构。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | `RunDrawChat` 写 `options["engine"]`，`RunFreeForm` 把 draw surface 的合法 engine 写入 typed ctx，工具读取 ctx 覆盖 args | 复用现有 actor ctx 模式；覆盖两条执行路径；不改 wire protocol | 需要新增 ctx helper 与工具测试 | 采用 |
| B | 在 `dispatchTool` 或 executor 执行前修改 args JSON | 工具无需感知 ctx | 需要同时覆盖 dispatcher 与 legacy executor；容易漏掉 Validate 顺序；修改 args 会影响事件记录语义 | 不采用 |
| C | 仅强化 prompt | 改动最小 | 不能保证 LLM 永不漂移，无法修复根因 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- `Engine.RunDrawChat` 将 `p.Engine` 规范化后写入 `options["engine"]`。
- `AgentLoop.RunFreeForm` 在 `options["surface"]=="draw"` 且 `options["engine"]` 合法时，调用 `WithDrawEngine(ctx, engine)`。
- 在 `pkg/agent` 增加 unexported typed ctx key 与 `WithDrawEngine` / `DrawEngineFromContext`。
- 在 drawtools 包增加 `effectiveEngine(ctx,args)` helper：若 ctx forced engine 非空则返回 forced engine，否则返回 args 中的 engine。
- 三个 diagram tools 的 Validate/Execute 都使用 effective engine。
- `cheatDrawioIR` 增加一句硬约束：调用三个工具时 engine 必须始终为 `"drawio"`，不可替换为 mermaid 或其它引擎。

### 3.2 选择理由

- `RunFreeForm` 顶部注入 ctx 后，`dispatchTool` 的 dispatcher 路径与 legacy executor 路径共享同一个 ctx，传播路径清晰。
- ctx key 使用 struct 类型，符合现有 `actor_context.go` 防碰撞模式。
- 工具内部覆盖确保即使未来其它调用方直接执行 tool，只要传入 forced ctx 也会得到一致行为。
- prompt 强化只做防御，不承担正确性保证。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 会话 engine 注入 ctx | AFK | — | US-2 | 单测或代码路径检查确认 `RunDrawChat -> RunFreeForm -> dispatchTool -> Execute` 使用同 ctx |
| S-2 | 三个 drawtools 使用 effective engine | AFK | S-1 | US-1/US-2 | 生成/修改工具错传 mermaid 仍返回 `<mxfile`；模板检索请求 engine 为 drawio |
| S-3 | prompt 防御与验证 | AFK | S-2 | US-3 | gofmt、go build、指定 go test 通过 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | DrawChat options 增加 engine | 内部参数，服务端可信 |
| 代码（模块/接口级） | AgentLoop 注入 draw engine ctx | 仅 draw surface 生效 |
| 代码（模块/接口级） | drawtools effective engine | ctx forced engine 覆盖 LLM args |
| 文档/prompt | `cheatDrawioIR` 增加 engine 强约束 | 降低 LLM 漂移 |
| 测试 | drawio generate/modify/retrieve 覆盖错 engine | 防回归 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 外部 HTTP/SSE: 无。
- 内部 options: DrawChat loop 增加 `engine` 键。

### 6.2 数据结构变更

- 无持久化数据结构变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。非 draw surface 不注入 forced engine。
- 前端兼容: 是。SSE 事件结构不变。
- 数据兼容: 是。无 schema 变更。
- 部署兼容: 是。无需新增环境变量或服务依赖。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| LLM args 中 engine 与会话 engine 不一致但事件记录显示原 args | 排查时可能看到 LLM 漂移 | 工具结果 engine 使用 effective engine；交付说明明确机制 | SSE tool_result 的 `engine` 与 `source.final` 校验 |
| 直接调用 drawtools 且未传 ctx | 仍信任 args | helper 对无 ctx 保持旧行为 | 单元测试覆盖 forced ctx 场景 |
| ctx 注入条件过宽 | 非 DrawChat 工具受影响 | 仅 `surface=draw` 且 engine 合法时注入 | agent tool 调用日志 |

## 9. 回滚方案

### 9.1 回滚条件

- 指定测试或构建出现无法接受的回归。
- 非 draw surface 工具调用行为被误改。

### 9.2 回滚步骤

1. 回退本任务新增的 ctx helper、RunDrawChat options engine 与 RunFreeForm 注入逻辑。
2. 回退 drawtools effective engine helper 与测试。
3. 回退 `cheatDrawioIR` 约束文本。

### 9.3 回滚影响

- 回滚后 drawio 会话仍可能被 LLM 漂移到 mermaid，原缺陷恢复。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- 新增/扩展单测覆盖 generate、modify、retrieve 的 forced engine。
- `go test ./pkg/agent/... ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...`

### 10.3 冒烟验证

- 本次不部署，不做真实 SSE。由 reviewer 在 live 环境完成端到端验收。

### 10.4 监控观察点

- DrawChat SSE 中 tool_result 返回 engine 应为会话 engine。
- drawio 会话不应再出现 Mermaid source 导致的 `missing_mxfile`。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 agent loop 内部传播与 drawtools engine 选择。
- 需补充事项: 无。
