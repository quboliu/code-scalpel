# 交付总结与闭环

## 文档信息

- Task ID: 202604021800-agent-integration-wiring
- 日期: 2026-04-02

## 变更说明

将 P0-P3 已创建但未接入运行路径的组件逐个接线到实际执行路径，同时适配前端 SSE 事件消费。

### 后端接入清单

| 组件 | 接入位置 | 状态 |
|------|----------|------|
| compact 事件名对齐 | `loop.go`: `"compact"` → `"context_compact"`（与前端一致） | ✅ |
| FeatureFlags | `engine.go`: 加载 `.code-scalpel/flags.json`，注入到 AgentLoop | ✅ |
| HookManager | `engine.go`: 加载 `.code-scalpel/hooks.json`，注入到 AgentLoop | ✅ |
| Hooks 执行 | `loop.go`: `dispatchTool` 中在工具执行前/后运行 hooks | ✅ |
| Deferred Loading | `loop.go`: 受 `FlagDeferredToolsEnabled` 控制切换 `ToToolDefinitionsWithDefer()` | ✅ |
| tool_search 处理 | `loop.go`: native loop 中拦截 tool_search 调用，动态注入发现的工具定义 | ✅ |
| Tool Use Summary | `loop.go`: 每轮工具执行后 emit `tool_use_summary` 事件 | ✅ |
| SkillLoader | `engine.go`: 从 `.code-scalpel/skills/` 和 `skills/` 目录加载 | ✅ |
| Skills → Strategy | `strategy.go`: `GetStrategy` fallback 到动态 skills | ✅ |
| MicroCompactStrategy | `loop.go`: 已加入 compact 策略链首位 | ✅（P2 时已接入） |

### 前端适配清单

| 文件 | 变更 |
|------|------|
| `lib/types/agent.ts` | 新增 6 个事件 data 接口：`ThinkingDeltaEventData`、`ToolUseSummaryEventData`、`ToolUseStartEventData`、`MaxTokensContinueEventData`、`ReactiveCompactEventData` |
| `lib/types/agent.ts` | `AgentStreamState` 新增 3 个字段：`thinkingDelta`、`toolUseSummaries`、`maxTokensRecoveryCount` |
| `hooks/useAgentStream.ts` | StreamAction 新增 6 个 action type |
| `hooks/useAgentStream.ts` | streamReducer 新增 6 个 case（thinking_delta、tool_use_summary、max_tokens_continue、reactive_compact、tool_use_start） |
| `hooks/useAgentStream.ts` | SSE 消费新增 6 个 event 路由 |
| `codesets/[id]/agent/page.tsx` | `ActiveSessionState` 新增 3 个字段 + 2 处初始化补全 + ExecutionTimeline 传参补全 |

### SSE 事件类型完整清单

| 事件 | 方向 | 数据 | 前端处理 |
|------|------|------|----------|
| `step_start` | 后端→前端 | step_number, step_type, tool_name | ✅ 已有 |
| `step_complete` | 后端→前端 | step_number, status, duration_ms, output | ✅ 已有 |
| `session_done` | 后端→前端 | status, result, error_message | ✅ 已有 |
| `error` | 后端→前端 | error_message | ✅ 已有 |
| `tool_use` | 后端→前端 | tool_use_id, tool_name, args | ✅ 已有 |
| `tool_result` | 后端→前端 | tool_use_id, result, is_error, duration_ms | ✅ 已有 |
| `text_delta` | 后端→前端 | text | ✅ 已有 |
| `agent_spawn` | 后端→前端 | child_session_id, prompt, mode | ✅ 已有 |
| `agent_done` | 后端→前端 | child_session_id, status, result | ✅ 已有 |
| `context_compact` | 后端→前端 | strategy, before_tokens, after_tokens | ✅ 已有+修正 |
| `thinking_delta` | 后端→前端 | text | ✅ 新增 |
| `tool_use_summary` | 后端→前端 | summary | ✅ 新增 |
| `max_tokens_continue` | 后端→前端 | recovery_count | ✅ 新增 |
| `reactive_compact` | 后端→前端 | reason | ✅ 新增 |
| `tool_use_start` | 后端→前端 | tool_use_id, tool_name | ✅ 新增 |

## 验证结果

| 项目 | 状态 |
|------|------|
| `go build ./...` | ✅ |
| `go test ./pkg/agent/...` 91 PASS | ✅ |
| `npx tsc --noEmit` 0 errors | ✅ |

## 接入后的组件状态总表

| 组件 | 生效？ | 触发条件 |
|------|--------|----------|
| ContextWindowManager | ✅ | 自动（每轮检查） |
| Tool Result Budget | ✅ | 自动（工具结果 > 50K 字符时） |
| System Prompt Builder | ✅ | 自动（替换旧 prompt） |
| Token Tracker | ✅ | 自动（每轮 API 调用后） |
| 并发工具执行 | ✅ | 自动（isConcurrencySafe 的工具并行） |
| max_tokens 续接 | ✅ | 自动（最多 3 次） |
| Reactive Compact | ✅ | 自动（prompt_too_long 时触发） |
| ToolDispatcher | ✅ | 自动（registry 中的工具走 dispatcher） |
| MicroCompact | ✅ | 自动（compact 策略链首位） |
| Hooks | ✅ | 存在 `.code-scalpel/hooks.json` 时生效 |
| Feature Flags | ✅ | 存在 `.code-scalpel/flags.json` 时生效 |
| Deferred Loading | ✅ | `flags.json` 中 `deferred_tools_enabled: true` 时 |
| Skills | ✅ | `.code-scalpel/skills/*.yaml` 存在时 |
| Tool Use Summary | ✅ | 自动（每轮工具执行后 emit） |
| Streaming | ⏳ | 需要 LLM provider 实现 `StreamingChatCompletionProvider` |
| Extended Thinking | ⏳ | 需要 LLM provider 传递 `ThinkingConfig` |
| Prompt Cache (BuildBlocks) | ⏳ | 需要 LLM provider 支持 `SystemPromptBlocks` |
| Memory | ⏳ | FileMemoryStore 就绪，需在 prompt 中注入 + session 结束后提取 |
| AbortController | ⏳ | 就绪，需替换 loop 中的裸 context |
| Background Agent | ⏳ | SpawnBackground 就绪，需 SpawnAgentTool expose mode 参数 |
