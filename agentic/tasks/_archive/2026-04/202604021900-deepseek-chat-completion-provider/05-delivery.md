# 交付总结与闭环：DeepSeek ChatCompletionProvider 适配

## 文档信息

- Task ID: 202604021900-deepseek-chat-completion-provider
- 日期: 2026-04-02

## 变更说明

### 改了什么

1. **`pkg/generation/deepseek.go`**：
   - 扩展内部类型 `deepSeekMessage` 支持 `tool_calls`、`tool_call_id`、`name` 字段
   - `Content` 从 `string` 改为 `*string` 以支持 null（assistant 只有 tool_calls 无 content 时）
   - 新增 `deepSeekToolCall`、`deepSeekFnCall` 内部类型
   - 扩展 `deepSeekChatRequest` 支持 `tools` 和 `tool_choice` 字段
   - 新增 `CompleteChat()` 方法实现 `generation.FunctionCallingProvider`
   - 新增 `CompleteChatStream()` 方法（暂时回退到非 streaming）
   - 同步更新 `buildMessages()`、`Complete()`、`CompleteStream()` 以适配 `*string` Content

2. **`pkg/api/router.go`**：
   - 新增 `SupportsToolUse()` — 检测 inner provider 是否实现 `FunctionCallingProvider`
   - 新增 `ChatComplete()` — 完整的 agent 类型 ↔ generation 类型双向转换
   - 新增 `agentMsgToGenMsg()` — agent.Message → generation.ChatMessage 转换
   - 新增 `genMsgToAgentBlocks()` — generation.ChatMessage → agent.ContentBlock 转换
   - 添加编译时类型断言确认接口满足

### 为什么这么改

使 agent loop 能通过 native tool_use 模式执行，利用 LLM 原生的工具选择能力，消除 Planner 模式额外的 LLM 调用开销。

### 改动了哪些文件

- `pkg/generation/deepseek.go`（扩展 function calling 支持）
- `pkg/api/router.go`（扩展 adapter 桥接）

### 是否有配置变更/接口变更/数据变更

- 无配置变更
- 新增接口方法（向后兼容）
- 无数据变更

### 回滚方案

删除新增方法和类型断言即可，不影响现有功能。

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| `agentLLMAdapter` 通过 `ChatCompletionProvider` 类型断言 | ✅ | 编译时断言通过 |
| `go build ./...` 编译通过 | ✅ | 编译无错误 |
| 现有 agent 测试不受影响 | ✅ | 91 个测试通过 |
| 现有 generation 测试不受影响 | ✅ | 无回归 |
| 集成测试走 native 路径 | ⏳ | 需要 DeepSeek API 可用时验证 |

### 遗留问题

1. `CompleteChatStream` 暂时回退到非 streaming（完整 streaming 适配为下一个任务）
2. 运行时端到端验证需要 DeepSeek API 可用

### 上线建议

代码改动安全，可以合并。native tool_use 路径在 DeepSeek API 可用时自动生效。
