# 现状分析：Streaming ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021930-streaming-chat-completion-provider
- 日期: 2026-04-02

## 当前功能实现

### agent 包已有完整 streaming 基础设施

- `StreamingChatCompletionProvider` 接口（`streaming.go:37-52`）— 定义 `ChatCompleteStream` 返回 `<-chan StreamEvent`
- `StreamEvent` 类型（`streaming.go:6-35`）— 支持 text_delta、tool_use_start/delta/end、message_delta/end、error
- `StreamAssembler`（`streaming.go:64-164`）— 将 StreamEvent 组装回 ChatCompletionResult
- `runStreamingNativeToolUse`（`loop.go:141-301`）— 完整的 streaming 消费循环，工具在 stream 过程中即开始执行

### generation 包已有 streaming 回调类型

- `ChatStreamCallback`（`provider.go:119`）— `func(content string, toolCalls []ToolCall, done bool)`
- `FunctionCallingProvider.CompleteChatStream`（`provider.go:125`）

### DeepSeek 已有基础 streaming

- `CompleteStream`（`deepseek.go:208-291`）— 已实现 SSE 解析，但只处理 text content delta，不处理 tool_calls delta
- `CompleteChatStream`（`deepseek.go:412-426`）— 当前是伪实现，回退到非 streaming

### agentLLMAdapter 现状

只实现 `agent.ChatCompletionProvider`，没有 `ChatCompleteStream` 和 `SupportsStreaming`。

## DeepSeek/OpenAI Streaming Function Calling SSE 格式

```
data: {"choices":[{"delta":{"role":"assistant","content":null,"tool_calls":[{"index":0,"id":"call_abc","type":"function","function":{"name":"get_weather","arguments":""}}]}}]}

data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\"lo"}}]}}]}

data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"cation"}}]}}]}

data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\":\"SF\"}"}}]}}]}

data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}

data: {"usage":{"prompt_tokens":100,"completion_tokens":50,"total_tokens":150}}

data: [DONE]
```

关键点：
- `tool_calls` 在 delta 中渐进式出现
- 首个 delta 包含 `id`、`type`、`function.name`
- 后续 delta 只有 `function.arguments` 增量
- `finish_reason` 在最后一个 choice delta 中
- `usage` 可能在最后的 chunk 中（需要 `stream_options.include_usage`）
