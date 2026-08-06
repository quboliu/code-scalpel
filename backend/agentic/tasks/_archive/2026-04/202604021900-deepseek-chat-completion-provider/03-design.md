# 方案设计：DeepSeek ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021900-deepseek-chat-completion-provider
- 日期: 2026-04-02

## 最终方案

两层适配：

1. **DeepSeek 层**：`DeepSeekClient` 实现 `generation.FunctionCallingProvider`
2. **Adapter 层**：`agentLLMAdapter` 桥接 `generation.FunctionCallingProvider` → `agent.ChatCompletionProvider`

### 选择理由

- generation 包已有完整的 function calling 类型体系（`ChatMessage`、`ToolCall` 等），DeepSeek 客户端直接实现这些类型
- agentLLMAdapter 负责 generation 类型 ↔ agent 类型的转换，保持两个包的解耦

## 变更点清单

### 1. `pkg/generation/deepseek.go` — 扩展 function calling

**扩展内部类型：**

```go
// deepSeekMessage 增加 tool_calls 和 tool_call_id 字段
type deepSeekMessage struct {
    Role       string          `json:"role"`
    Content    *string         `json:"content,omitempty"`  // 改为指针，支持 null
    ToolCalls  []deepSeekToolCall `json:"tool_calls,omitempty"`
    ToolCallID string          `json:"tool_call_id,omitempty"`
    Name       string          `json:"name,omitempty"`
}

// deepSeekChatRequest 增加 tools 和 tool_choice 字段
type deepSeekChatRequest struct {
    // ... 现有字段 ...
    Tools      []generation.ToolDefinition `json:"tools,omitempty"`
    ToolChoice any                         `json:"tool_choice,omitempty"`
}
```

**新增方法：**
- `CompleteChat(ctx, ChatCompletionRequest) (*ChatCompletionResult, error)`
- `CompleteChatStream(ctx, ChatCompletionRequest, ChatStreamCallback) (*ChatCompletionResult, error)`（本次只做非 streaming 版本）

### 2. `pkg/api/router.go` — 扩展 agentLLMAdapter

**新增方法：**
- `ChatComplete(ctx, agent.ChatCompletionRequest) (*agent.ChatCompletionResult, error)`
- `SupportsToolUse() bool`

**类型转换映射：**

| agent 类型 | generation 类型 |
|-----------|----------------|
| `agent.Message{Role: RoleUser}` | `generation.ChatMessage{Role: "user"}` |
| `agent.Message{Role: RoleAssistant, Content: [tool_use]}` | `generation.ChatMessage{Role: "assistant", ToolCalls: [...]}` |
| `agent.Message{Role: RoleTool, Content: [tool_result]}` | `generation.ChatMessage{Role: "tool", ToolCallID: "..."}` |
| `agent.ToolDefinition` | `generation.ToolDefinition{Type: "function", Function: {...}}` |
| `generation.ChatMessage{ToolCalls: [...]}` | `agent.ContentBlock{Type: "tool_use"}` |
| `FinishReason: "tool_calls"` | `agent.StopReasonToolUse` |
| `FinishReason: "stop"` | `agent.StopReasonEndTurn` |

## 兼容性影响

- 向后完全兼容：新增方法，不修改现有方法签名
- `Complete()` 和 `buildMessages()` 保持不变
- `deepSeekMessage.Content` 从 `string` 改为 `*string`，需要同步更新 `buildMessages()` 和 `Complete()` 中的引用

## 回滚方案

删除新增的方法即可，不影响现有功能。

## 验证方案

1. `go build ./...` — 编译通过
2. `go test ./pkg/generation/...` — 现有测试不受影响
3. `go test ./pkg/agent/...` — 现有测试不受影响
4. 如有 DeepSeek API 可用，可跑 `test_agent_api.sh` 验证 native tool_use 路径
