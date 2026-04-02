# 需求分析：Streaming ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021930-streaming-chat-completion-provider
- 任务级别: A 级（常规任务）
- 日期: 2026-04-02

## 需求背景

上一个任务（202604021900）完成了 DeepSeek `ChatCompletionProvider` 适配，使 native tool_use loop 能通过非 streaming 方式工作。但用户在 LLM 思考时看到空白等待，体验不佳。

agent loop 已实现 `runStreamingNativeToolUse`，优先检测 `StreamingChatCompletionProvider`。需要：
1. DeepSeek 客户端实现真正的 streaming function calling（SSE 解析 tool_calls delta）
2. `agentLLMAdapter` 桥接 `agent.StreamingChatCompletionProvider`

## 目标

1. `DeepSeekClient` 实现真正的 streaming chat completion（含 tool_calls delta 解析）
2. `agentLLMAdapter` 实现 `agent.StreamingChatCompletionProvider`（`ChatCompleteStream` + `SupportsStreaming`）
3. agent loop 自动走 streaming native tool_use 路径

## 非目标

- 修改 agent loop 本身的 streaming 消费逻辑（已实现）
- 修改 StreamAssembler（已实现）

## 影响范围

- `pkg/generation/deepseek.go` — 实现真正的 streaming function calling
- `pkg/api/router.go` — 扩展 adapter 桥接 StreamingChatCompletionProvider

## 验收标准

1. `agentLLMAdapter` 通过 `agent.StreamingChatCompletionProvider` 类型断言
2. `go build ./...` 编译通过
3. 现有测试不受影响
4. DeepSeek streaming SSE 能正确解析 text delta 和 tool_calls delta
