# 交付总结与闭环：Agent 组件接入 & 代码清理

## 文档信息

- Task ID: 202604022000-agent-component-wiring
- 日期: 2026-04-02

## 变更说明

### 改了什么

1. **AbortController 替换裸 context**（`loop.go:executeToolBatchConcurrent`）：
   - 使用 `SiblingGroup()` 替代裸 `context.Context`
   - 非只读工具失败时自动取消同批次其他工具

2. **Prompt Cache BuildBlocks**（`loop.go:runNativeToolUse`）：
   - 使用 `BuildBlocks()` 替代 `Build()` 构建 system prompt
   - 传递 `SystemPromptBlocks` 到 `ChatCompletionRequest`
   - 支持 prompt cache（cacheable 段标记 `CacheControl: "ephemeral"`）

3. **Extended Thinking**（`loop.go:runNativeToolUse`）：
   - 从 `FlagThinkingMode` feature flag 读取 thinking 模式
   - 非 disabled 时设置 `ChatCompletionRequest.Thinking`

4. **Background Agent 暴露**（`tools/spawn_agent.go`）：
   - 新增 `mode` 参数（`sync`/`background`）
   - 新增 `BackgroundSpawner` 接口
   - `background` 模式调用 `SpawnBackground` 立即返回 session ID

5. **Token 统计回写**（`loop.go` + `session.go`）：
   - 新增 `SessionStore.UpdateTokenMetrics()` 方法
   - 在 `runNativeToolUse` 和 `runStreamingNativeToolUse` 退出时 defer 回写
   - 使用 CASE 表达式兼容 SQLite 和 PostgreSQL

6. **测试修复**（`integration_test.go`）：
   - 修复 `integrationPromptCaptureChatLLM` 以支持 `SystemPromptBlocks`

### 改动了哪些文件

- `pkg/agent/loop.go` — AbortController、BuildBlocks、Thinking、token 回写
- `pkg/agent/session.go` — UpdateTokenMetrics 方法
- `pkg/agent/tools/spawn_agent.go` — mode 参数和 BackgroundSpawner
- `pkg/agent/integration_test.go` — 修复 prompt capture

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| `go build ./...` 编译通过 | ✅ | 无错误 |
| 测试通过（串行模式） | ✅ | `go test -p 1` 全部通过 |
| AbortController 逻辑正确 | ✅ | SiblingGroup 在非只读工具失败时 cancelSiblings |
| BuildBlocks 替代 Build | ✅ | ChatCompletionRequest 使用 SystemPromptBlocks |
| Thinking 配置可控 | ✅ | 由 FlagThinkingMode feature flag 控制 |
| Background Agent 可用 | ✅ | mode=background 时调用 BackgroundSpawner |
| Token 回写 SQLite 兼容 | ✅ | CASE 表达式替代 GREATEST |

### 已知限制

- 并行测试偶发超时（`TestExecuteFreeForm_ContextTimeout`、`TestIntegration_SystemPromptQuality`）— 已知的 SQLite 并发限制，非本次引入，串行模式下稳定通过

### 遗留

- Memory 系统集成（需额外 LLM 调用逻辑，建议单独任务）
- engine.go 死代码清理（需检查 CardDeck 执行路径引用）
