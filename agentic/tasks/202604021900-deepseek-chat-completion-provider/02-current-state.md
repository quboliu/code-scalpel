# 现状分析：DeepSeek ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021900-deepseek-chat-completion-provider
- 日期: 2026-04-02

## 当前功能实现

### generation 包已有 Function Calling 类型

`pkg/generation/provider.go` 已定义完整的 function calling 类型体系：

- `ChatMessage` — 支持 `tool_calls`（assistant）和 `tool_call_id`（tool）
- `ToolCall` / `FunctionCall` — 工具调用结构
- `ToolDefinition` / `FunctionSchema` — 工具定义
- `ChatCompletionRequest` / `ChatCompletionResult` — 请求/响应
- `FunctionCallingProvider` 接口 — `CompleteChat` + `CompleteChatStream`

### DeepSeek 客户端现状

`pkg/generation/deepseek.go` 的 `DeepSeekClient` 只实现了：
- `CompletionProvider`（`Complete`）
- `StreamingProvider`（`CompleteStream`）

内部类型 `deepSeekMessage` 和 `deepSeekChatRequest` 不支持 `tool_calls` 和 `tools` 字段。

### agentLLMAdapter 现状

`pkg/api/router.go:40-65` 的 `agentLLMAdapter` 只实现了 `agent.CompletionProvider`，仅有 `Name()`、`Available()`、`Complete()` 三个方法。

### agent loop 调用路径

`pkg/agent/loop.go` 的 `RunFreeForm()` 通过类型断言判断走 native 还是 planner：

```go
if chatLLM, ok := l.llm.(ChatCompletionProvider); ok && chatLLM.SupportsToolUse() {
    return l.runNativeToolUse(ctx, chatLLM, goal, ...)
}
return l.runPlannerBased(ctx, goal, ...)
```

## 数据流/调用链

```
HTTP Handler → Engine.ExecuteFreeForm → Loop.RunFreeForm
    → 类型断言 ChatCompletionProvider
    → (当前失败) → runPlannerBased (Planner 模式)
    → (适配后) → runNativeToolUse (Native 模式)
        → chatLLM.ChatComplete(ChatCompletionRequest)
        → 解析 tool_use blocks → 执行工具 → 追加 tool_result → 循环
```

## 与本次需求相关的模块

| 模块 | 文件 | 关系 |
|------|------|------|
| DeepSeek 客户端 | `pkg/generation/deepseek.go` | 需要扩展 function calling |
| generation 类型 | `pkg/generation/provider.go` | 已有 FC 类型，直接使用 |
| LLM 适配器 | `pkg/api/router.go` | 需要扩展桥接 |
| agent 类型 | `pkg/agent/types.go` + `messages.go` | 目标接口 |
| agent loop | `pkg/agent/loop.go` | 消费方，不需修改 |

## 可能受影响的上下游

- 上游：无，新增方法不影响现有方法
- 下游：agent loop 将自动检测到 ChatCompletionProvider 并切换到 native 模式
