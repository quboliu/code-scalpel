# 需求分析：DeepSeek ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021900-deepseek-chat-completion-provider
- 任务级别: A 级（常规任务）
- 日期: 2026-04-02

## 需求背景

P0-P3 Agent 架构改造已完成代码实现，native tool_use loop（`runNativeToolUse`）框架就绪。但当前 `agentLLMAdapter` 只实现了 `agent.CompletionProvider`，没有实现 `agent.ChatCompletionProvider`，导致 `loop.RunFreeForm()` 始终走 Planner 模式。所有 native tool_use 增强（并发工具执行、max_tokens 续接、reactive compact、tool_use_summary SSE 事件等）无法触发。

## 目标

1. 让 DeepSeek provider 支持 OpenAI 兼容的 function calling（`tools` + `tool_calls`）
2. 让 `agentLLMAdapter` 实现 `agent.ChatCompletionProvider` 接口
3. 使 agent loop 能通过 native tool_use 模式执行

## 非目标

- Streaming 适配（`StreamingChatCompletionProvider`）— 单独任务
- Memory 系统集成 — 单独任务
- 其他组件接入（AbortController、Prompt Cache 等）— 单独任务

## 输入输出

- 输入：`agent.ChatCompletionRequest`（含 Messages、Tools、SystemPrompt）
- 输出：`agent.ChatCompletionResult`（含 ContentBlock、StopReason、token 统计）

## 影响范围

- `pkg/generation/deepseek.go` — 扩展支持 function calling
- `pkg/api/router.go` — 扩展 `agentLLMAdapter` 桥接 ChatCompletionProvider

## 约束条件

- DeepSeek API 兼容 OpenAI 格式，支持 `tools` 和 `tool_choice` 参数
- 必须保持向后兼容，不破坏现有 `Complete()` 和 Planner 模式
- 消息格式转换必须正确处理 text / tool_use / tool_result 三种 ContentBlock

## 风险点

- DeepSeek tool calling 可能有细微差异（tool_call ID 格式等）
- assistant 消息中 content 可能为 null（只有 tool_calls 时）

## 验收标准

1. `agentLLMAdapter` 通过 `agent.ChatCompletionProvider` 类型断言
2. `go build ./...` 编译通过
3. 现有 `go test ./pkg/agent/...` 和 `go test ./pkg/generation/...` 不受影响
4. 集成测试 `TestIntegration_NativeToolUse_EndToEnd` 能走 native 路径（需要 DeepSeek API 可用）
