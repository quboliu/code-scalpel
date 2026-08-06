# Agent 改造下一步工作交接

> **日期**: 2026-04-02  
> **上下文**: P0-P3 Agent 架构改造已完成代码实现和接入，通过 91 个单元测试 + 6 个集成测试 + 9 个真实 API 测试  
> **当前状态**: Planner 模式正常工作；Native tool_use 模式框架就绪但缺少 LLM Provider 适配

---

## 一、最高优先级：DeepSeek ChatCompletionProvider 适配

### 问题

当前 `agentLLMAdapter`（`pkg/api/router.go:40-65`）只实现了 `agent.CompletionProvider`，没有实现 `agent.ChatCompletionProvider`。导致 `loop.RunFreeForm()` 始终走 Planner 模式，所有 native tool_use 增强（并发工具执行、max_tokens 续接、reactive compact、tool_use_summary SSE 事件等）无法触发。

### 要做什么

给 `agentLLMAdapter` 实现 `ChatCompletionProvider` 接口：

```go
// pkg/api/router.go — 扩展 agentLLMAdapter

func (a agentLLMAdapter) SupportsToolUse() bool { return true }

func (a agentLLMAdapter) ChatComplete(ctx context.Context, req agent.ChatCompletionRequest) (*agent.ChatCompletionResult, error) {
    // 1. 将 agent.ChatCompletionRequest 转换为 DeepSeek API 的 chat completion 格式
    //    - req.SystemPrompt → messages[0] with role="system"
    //    - req.Messages → 转换 agent.Message 到 DeepSeek message 格式
    //    - req.Tools → 转换 agent.ToolDefinition 到 DeepSeek tools 格式
    // 2. 调用 DeepSeek API 的 /chat/completions 端点
    // 3. 将响应转换回 agent.ChatCompletionResult
    //    - 解析 tool_calls → agent.ContentBlock (type="tool_use")
    //    - 解析 content → agent.ContentBlock (type="text")
    //    - 映射 finish_reason: "tool_calls" → StopReasonToolUse, "stop" → StopReasonEndTurn
}
```

### 关键参考

- DeepSeek API 兼容 OpenAI 格式，支持 `tools` 和 `tool_choice` 参数
- DeepSeek 的 tool calling 文档：https://api-docs.deepseek.com/guides/function_calling
- 现有的 DeepSeek provider 代码在 `pkg/generation/deepseek.go`
- `agent.ChatCompletionRequest` 和 `agent.ChatCompletionResult` 定义在 `pkg/agent/types.go:148-165`
- `agent.Message` 和 `agent.ContentBlock` 定义在 `pkg/agent/messages.go`

### 消息格式转换映射

| agent 类型 | DeepSeek API 格式 |
|-----------|------------------|
| `Message{Role: RoleUser, Content: [{Type: "text", Text: "..."}]}` | `{"role": "user", "content": "..."}` |
| `Message{Role: RoleAssistant, Content: [{Type: "text"}, {Type: "tool_use"}]}` | `{"role": "assistant", "content": "...", "tool_calls": [...]}` |
| `Message{Role: RoleTool, Content: [{Type: "tool_result"}]}` | `{"role": "tool", "tool_call_id": "...", "content": "..."}` |
| `ToolDefinition{Name, Description, InputSchema}` | `{"type": "function", "function": {"name": "...", "description": "...", "parameters": {...}}}` |

### 验证方式

适配完成后，重新跑集成测试 `TestIntegration_NativeToolUse_EndToEnd` 应该走 native 路径（LLM 调 2 次：tool_use → end_turn），SSE 应该 emit `tool_use`, `tool_result`, `text_delta`, `tool_use_summary` 事件。

---

## 二、Streaming Provider 适配

### 问题

`StreamingChatCompletionProvider` 接口（`pkg/agent/streaming.go:37-51`）已定义，`runStreamingNativeToolUse`（`loop.go`）已实现，但没有 LLM provider 实现 `ChatCompleteStream` 方法。

### 要做什么

DeepSeek 支持 SSE streaming（`stream: true` 参数），需要实现：

```go
func (a agentLLMAdapter) SupportsStreaming() bool { return true }

func (a agentLLMAdapter) ChatCompleteStream(ctx context.Context, req agent.ChatCompletionRequest) (<-chan agent.StreamEvent, error) {
    // 1. 构建 DeepSeek API 请求（同 ChatComplete），加 stream: true
    // 2. 发起 HTTP 请求，获取 SSE response body
    // 3. 启动 goroutine 解析 SSE data 行，转换为 agent.StreamEvent 写入 channel
    //    - "choices[0].delta.content" → StreamEvent{Type: "text_delta", Text: "..."}
    //    - "choices[0].delta.tool_calls" → StreamEvent{Type: "tool_use_start/delta/end", ...}
    //    - "[DONE]" → close channel
}
```

### 参考

- `agent.StreamEvent` 类型定义在 `pkg/agent/streaming.go:7-33`
- `StreamAssembler` 在 `pkg/agent/streaming.go:64-152` 负责将 StreamEvent 组装回 ChatCompletionResult
- DeepSeek streaming 响应格式与 OpenAI SSE 相同

---

## 三、尚未生效的组件接入

以下组件代码已写好但未完全接入运行路径：

### 3.1 Memory 系统集成

- `FileMemoryStore` 在 `pkg/agent/memory.go`，已有完整 CRUD + 搜索
- **缺少**：
  1. 在 `SystemPromptBuilder` 中添加 memory section（查询相关记忆 → 注入 prompt）
  2. 在 session 完成后自动提取记忆（调 LLM 从报告中提取值得记住的发现）
  3. 在 `Engine` 中初始化 `FileMemoryStore` 并传入 loop

### 3.2 AbortController 替换裸 context

- `AbortController` 在 `pkg/agent/abort.go`
- **缺少**：在 `executeToolBatchConcurrent` 中使用 `SiblingGroup()` 替代当前的裸 `context.Context`，实现"一个工具失败立即取消同批次其他工具"

### 3.3 Prompt Cache (BuildBlocks)

- `SystemPromptBuilder.BuildBlocks()` 在 `pkg/agent/system_prompt.go`，返回 `[]SystemPromptBlock` 带 `CacheControl`
- **缺少**：`runNativeToolUse` 中调用 `BuildBlocks()` 而非 `Build()`，并将结果赋给 `ChatCompletionRequest.SystemPromptBlocks`
- 需要 DeepSeek/Claude provider 支持 `SystemPromptBlocks`（Claude 原生支持 `cache_control`，DeepSeek 不支持可忽略）

### 3.4 Background Agent 在 SpawnAgentTool 中暴露

- `SpawnBackground` 在 `pkg/agent/subagent_background.go`
- **缺少**：在 `pkg/agent/tools/spawn_agent.go` 的 `Parameters()` 中添加 `mode` 参数（"sync"/"background"），`Execute()` 中根据 mode 调用 `SpawnChild` 或 `SpawnBackground`

### 3.5 Extended Thinking

- `ThinkingConfig` 在 `pkg/agent/thinking.go`
- `ChatCompletionRequest.Thinking` 字段已添加
- **缺少**：在 `runNativeToolUse` 中设置 `Thinking: &ThinkingConfig{Mode: ThinkingAdaptive}`，并在 provider 中转换为 API 参数

---

## 四、已知的代码质量问题

### 4.1 engine.go 中的死代码

`executeFreeForm` 已重构为委托给 `loop.RunFreeForm()`，但 `engine.go` 中仍有大量旧的辅助函数可能不再被调用：
- `executeToolStep` (engine 层面的，不是 loop 的)
- `executeParallelTools`
- `handleSearchTools` / `recordSearchToolStep`
- `synthesizeWithEvaluation`

需要检查这些函数是否还被 `executeStrategy`（CardDeck 执行路径）或其他入口调用。如果只被旧 `executeFreeForm` 调用，可以清理。

### 4.2 Planner 模式的 System Prompt

Planner 模式（`loop.go:runPlannerBased`）仍然使用旧的 `contextMgr`（ContextManager）而非新的 `promptBuilder`。Planner 的 prompt 在 `planner.go` 中独立构建。可以考虑统一。

### 4.3 Token 统计未回写到 Session

native loop 的 `TokenTracker` 追踪了真实 token 用量，但 `store.SetSuccess()` 调用时没有传入 token 统计。需要在 `SetSuccess` 或一个新的 `UpdateSessionMetrics` 调用中回写 `total_prompt_tokens` 和 `total_completion_tokens`。

### 4.4 测试中的并行竞争

`TestExecuteFreeForm_ContextTimeout` 和 `TestListSessions` 在并行执行时偶尔超时（单独跑没问题）。可能是 SQLite in-memory 数据库的并发限制。可以给这些测试加 `t.Parallel()` 控制，或使用 `-p 1` 串行执行。

---

## 五、文件位置速查

| 组件 | 文件 |
|------|------|
| Agent Loop（核心循环） | `pkg/agent/loop.go` |
| Engine（入口） | `pkg/agent/engine.go` |
| 类型定义 | `pkg/agent/types.go` |
| 消息类型 | `pkg/agent/messages.go` |
| System Prompt | `pkg/agent/system_prompt.go` |
| Token 追踪 | `pkg/agent/token_tracker.go` |
| 上下文窗口管理 | `pkg/agent/context_window.go` |
| Tool Result Budget | `pkg/agent/tool_result_budget.go` |
| 工具分区（并发） | `pkg/agent/tool_partition.go` |
| Streaming | `pkg/agent/streaming.go` |
| Compact 策略 | `pkg/agent/compact.go`, `pkg/agent/compact_micro.go` |
| Hooks | `pkg/agent/hooks.go` |
| Memory | `pkg/agent/memory.go` |
| Feature Flags | `pkg/agent/feature_flags.go` |
| Skills | `pkg/agent/skill.go` |
| Tool 扩展接口 | `pkg/agent/tool.go`, `pkg/agent/tool_extensions.go` |
| Abort 控制 | `pkg/agent/abort.go` |
| Thinking | `pkg/agent/thinking.go` |
| Tool Use Summary | `pkg/agent/tool_use_summary.go` |
| Background Agent | `pkg/agent/subagent_background.go` |
| 集成测试 | `pkg/agent/integration_test.go` |
| API 测试脚本 | `test_agent_api.sh` |
| LLM 适配器 | `pkg/api/router.go:40-65`（需要扩展） |
| DeepSeek Provider | `pkg/generation/deepseek.go` |
| 前端 SSE Hook | `web/app/src/hooks/useAgentStream.ts` |
| 前端类型定义 | `web/app/src/lib/types/agent.ts` |

---

## 六、设计文档索引

| 文档 | 内容 |
|------|------|
| `docs/insights/agent-gap-analysis-vs-claude-code.md` | 28 项差距分析（对标 Claude Code 2.1.88 源码） |
| `docs/insights/agent-p0-critical-fixes-design.md` | P0 设计：上下文管理、Streaming、Tool Result Budget |
| `docs/insights/agent-p1-quality-improvements-design.md` | P1 设计：System Prompt、Token 计数、Recovery、Dispatcher、并发 |
| `docs/insights/agent-p2-architecture-enhancements-design.md` | P2 设计：Cache、Thinking、MicroCompact、Memory、Hooks、Deferred、Messages、Abort |
| `docs/insights/agent-p3-feature-expansion-design.md` | P3 设计：SubAgent、Skills、ToolExtensions、FeatureFlags、Telemetry |
