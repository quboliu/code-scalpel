# 方案设计：Streaming ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021930-streaming-chat-completion-provider
- 日期: 2026-04-02

## 最终方案

两层实现，与非 streaming 适配保持一致的分层：

### 1. `pkg/generation/deepseek.go` — 重写 `CompleteChatStream`

将伪实现替换为真正的 SSE 解析：
- 发起 `stream: true` 的 HTTP 请求（带 `tools`）
- 逐行解析 SSE data
- 解析 `delta.content` → 调用 `cb(content, nil, false)`
- 解析 `delta.tool_calls` → 累积到 `[]ToolCall`
- 解析 `finish_reason` + `usage` → 构建最终 `ChatCompletionResult`
- 遇到 `[DONE]` → 调用 `cb("", toolCalls, true)` 并返回

注意：DeepSeek streaming tool_calls 是渐进式的，需要在客户端累积 arguments。

### 2. `pkg/api/router.go` — 扩展 agentLLMAdapter

新增两个方法：

```go
func (a agentLLMAdapter) SupportsStreaming() bool
func (a agentLLMAdapter) ChatCompleteStream(ctx, req) (<-chan agent.StreamEvent, error)
```

`ChatCompleteStream` 内部启动 goroutine：
1. 调用 `generation.CompleteChatStream(genReq, callback)`
2. callback 中将 generation 回调事件转换为 `agent.StreamEvent` 写入 channel

但 generation 包的 `ChatStreamCallback` 是粗粒度的（只有 content + toolCalls + done），而 agent 的 `StreamEvent` 是细粒度的（text_delta、tool_use_start/delta/end）。

**方案调整**：不使用 generation 包的 `CompleteChatStream` 回调接口，而是在 adapter 层直接调用 DeepSeek HTTP 并解析 SSE，输出细粒度 `agent.StreamEvent`。

或者更简洁：在 DeepSeek 客户端新增一个方法返回 channel 而非回调。

**最终决定**：在 `agentLLMAdapter` 中直接发起 HTTP streaming 请求并解析 SSE，因为：
- generation 包的回调接口粒度太粗，无法支持 tool_use_start/delta/end
- adapter 层已经知道 DeepSeek API 格式
- 避免在 generation 包引入 agent 依赖

实际上更好的做法是：给 DeepSeek 客户端增加一个 `CompleteChatStreamRaw` 方法返回 `<-chan deepSeekStreamEvent`，然后 adapter 转换。但这会暴露内部类型。

**最终最简方案**：在 adapter 层用一个独立的 helper 函数做 SSE 解析。adapter 直接构造 HTTP 请求调 DeepSeek API，解析 SSE 输出 `agent.StreamEvent`。这避免了跨包类型暴露，且 streaming 逻辑集中在一处。

## 变更点清单

1. `pkg/api/router.go`：
   - 新增 `SupportsStreaming() bool`
   - 新增 `ChatCompleteStream(ctx, req) (<-chan agent.StreamEvent, error)`
   - 新增内部 SSE 解析 helper
   - 更新编译时类型断言为 `agent.StreamingChatCompletionProvider`

2. `pkg/generation/deepseek.go`：
   - 导出 `BaseURL()` 和 `APIKey()` getter（供 adapter 构造 HTTP 请求）
   - 或者：导出一个 `DoStreamingRequest(ctx, payload) (io.ReadCloser, error)` 方法

**再次调整**：为避免暴露敏感信息（API key），不导出 getter。改为在 DeepSeek 客户端直接实现 channel-based streaming 方法。

**最终确定方案**：
- 在 `pkg/generation/deepseek.go` 新增 `CompleteChatStreamEvents(ctx, req) (<-chan ChatStreamEvent, error)` 方法
- `ChatStreamEvent` 是 generation 包新增的细粒度事件类型
- adapter 层将 `generation.ChatStreamEvent` 转换为 `agent.StreamEvent`

这样职责清晰：DeepSeek 客户端负责 HTTP + SSE 解析，adapter 负责类型转换。
