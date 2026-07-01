# 02 现状分析

## 文档信息

- Task ID: 202606300403-drawio-engine-override
- 需求标题: DrawAgent 会话引擎强制覆盖工具参数
- 日期: 2026-06-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/drawchat/service_unified.go` 组装 DrawChat 请求并调用 `Engine.RunDrawChat`。
- Agent 启动: `pkg/agent/engine.go` 的 `RunDrawChat` 创建 session 后调用 `executeFreeForm(context.Background(), ...)`。
- Loop: `pkg/agent/loop.go` 的 `RunFreeForm` 与 `dispatchTool` 将 ctx 传给 dispatcher 或 legacy executor。
- 工具: `pkg/agent/tools/drawtools/generate_source.go`、`modify_source.go`、`retrieve_template.go`。
- Prompt: `pkg/agent/tools/drawtools/prompts.go` 的 `cheatDrawioIR`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/agent/engine.go` | DrawChat 参数进入 freeform loop | 是 |
| `pkg/agent/loop.go` | 从 options 注入 per-run ctx | 是 |
| `pkg/agent/actor_context.go` | 现有 ctx key 模式参考 | 否 |
| `pkg/agent/tools/drawtools/generate_source.go` | 生成源码并选择 drawio IR 分支 | 是 |
| `pkg/agent/tools/drawtools/modify_source.go` | 修改源码并选择 drawio IR 分支 | 是 |
| `pkg/agent/tools/drawtools/retrieve_template.go` | 模板检索按 engine 过滤 | 是 |
| `pkg/agent/tools/drawtools/prompts.go` | drawio 外层提示词约束 | 是 |
| `pkg/agent/tools/drawtools/drawio_ir_test.go` | drawio IR 现有测试 | 是 |

## 2. 当前数据流 / 调用链

```text
DrawChat HTTP/SSE 请求
  -> drawchat.Service.buildDrawSystemPrompt / RunDrawChat
  -> Engine.RunDrawChat(p.Engine)
  -> go executeFreeForm(context.Background(), sessionID, query, options)
  -> AgentLoop.RunFreeForm(ctx, ...)
  -> runNativeLoop / executeNativeToolStep / dispatchTool
  -> dispatcher.Dispatch(ctx, toolName, args) 或 executor.ExecuteTyped(ctx, toolName, argsJSON)
  -> tool.Validate(args)
  -> tool.Execute(ctx, args)
```

## 3. 当前实现机制

### 3.1 功能行为

- `RunDrawChat` 把 `p.Engine` 写进 session input JSON，但没有写入 loop `options`，也没有写入执行 ctx。
- `executeFreeForm` 使用新的 `context.Background()`，调用方传入的 HTTP ctx value 不会进入 loop。
- `RunFreeForm` 已有 `WithActorUserID` 模式：从服务端可信 `options["user_id"]` 写入 ctx，工具通过 `agent.ActorUserIDFromContext(ctx)` 读取。
- 三个 drawtools 当前都从 LLM args 读取 `engine`，没有会话级强制覆盖。

### 3.2 关键逻辑

- `generate_diagram_source` 只有当 `engine == "drawio"` 时才进入 `generateDrawioIR` + `renderDrawioIR`。
- `modify_diagram_source` 只有当 `engine == "drawio"` 时才进入 `editDrawioIR` + `renderDrawioIR`。
- `retrieve_diagram_template` 将 args 中的 `engine` 传入 `diagramset.SearchDiagramSetRequest.Engine`。
- dispatcher 与 legacy executor 都把同一个 ctx 传到 `tool.Execute`，但 Validate 只拿 args。

## 4. 已知问题

- 会话 engine 与工具参数没有系统级绑定，LLM 可以在 drawio 会话中传 `engine:"mermaid"`。
- Phase 1 缩短 `cheatDrawioIR` 后，prompt 对 engine 的锚定减弱，LLM 更容易为 flowchart 自行选择 Mermaid。
- 验证只在 drawio 输出校验阶段发现错误，失败太晚，用户看到 `missing_mxfile`。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Agent loop 上下文传播。
- Drawtools engine 解析。
- Drawio IR 生成/修改测试。

### 5.2 相关接口

- 外部接口不变。
- 内部新增 typed ctx accessor，用于工具读取强制 engine。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- `drawchat.Service` 已经把 req.Engine 传给 `RunDrawChat`，无需新增 API 字段。

### 6.2 下游影响

- drawio 工具输出将稳定进入 drawio IR 管线。
- 其它 engine 会话只在对应 engine 被写入 ctx 时覆盖成同值，行为等价于原来的正确工具参数。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: `DrawChatParams.Engine` 没有作为可信会话不变量传入工具执行层。
- 后续设计重点: 沿用 `WithActorUserID` 模式，把服务端可信 engine 通过 options 注入 ctx，并让工具 Validate/Execute 使用同一个 effective engine。
