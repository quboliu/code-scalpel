# Agent 架构差距分析：Code Scalpel vs Claude Code

> **日期**: 2026-04-02  
> **基准版本**: Claude Code 2.1.88（逆向重建源码）  
> **我方版本**: `pkg/agent/` 当前 main 分支（6,574 行 Go）  
> **分析方法**: 逐文件对比双方源码，按功能维度逐项分析

---

## 一、总体规模对比

| 维度 | Claude Code | Code Scalpel |
|------|------------|--------------|
| Agent 核心代码量 | ~30,000+ 行 TypeScript | ~6,574 行 Go |
| Tool 接口定义 | 792 行（`Tool.ts`） | 124 行（`tool.go`） |
| Query Loop | 1,729 行（`query.ts`） | 493 行（`loop.go`） |
| 上下文管理 | ~3,000 行（compact 目录 6 个文件） | ~410 行（`context_manager.go` + `compact.go`） |
| 工具执行 | ~2,500 行（toolExecution + toolOrchestration + StreamingToolExecutor） | 内联在 loop.go 中 |
| Hooks/权限 | ~3,600 行（toolHooks + permissions 目录 24 个文件） | 219 行（`middleware.go`） |
| Sub-agent | ~15 个文件（AgentTool 目录） | 196 行（`subagent.go`） |
| System Prompt | 914 行（`prompts.ts`）+ 69 行（`systemPromptSections.ts`） | 16 行内联在 `loop.go` |

---

## 二、差距详细分析

### P0 — 致命差距

#### 1. Native Loop 上下文无限增长（无 Auto-Compact 集成）

**Claude Code** (`src/services/compact/autoCompact.ts`, 351 行 + `compact.ts`, 1,705 行):

- 精确计算 context window：`getEffectiveContextWindowSize()` 根据模型获取实际窗口大小，减去 output 预留（`MAX_OUTPUT_TOKENS_FOR_SUMMARY = 20,000`）
- 多层阈值：`AUTOCOMPACT_BUFFER_TOKENS=13,000`、`WARNING_THRESHOLD=20,000`、`ERROR_THRESHOLD=20,000`、`BLOCKING_LIMIT`
- 基于实际 token 计数触发：`tokenCountWithEstimation(messages)` 优先使用 API 返回的真实 usage
- 熔断机制：`MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES=3`，连续失败 3 次后停止尝试
- 分层压缩策略：先尝试 `sessionMemoryCompaction` → 再 `compactConversation`（fork 子代理做 LLM 摘要）
- `postCompactCleanup` — 压缩后清理缓存、重置 prompt cache baseline
- 环境变量可调：`CLAUDE_CODE_AUTO_COMPACT_WINDOW`、`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`
- **Reactive Compact** — 收到 API 的 `prompt_too_long` 错误后自动压缩重试
- **(实验性) Context Collapse** — 90% 时开始 commit，95% 时 blocking spawn

**我们的实现** (`pkg/agent/context_manager.go` + `compact.go`):

- `CheckBudget` 基于累计 total tokens 的简单比例（0.7 warning, 0.9 critical），不是 context window 大小
- `CompactHistory` 是字符截断（保留最近 3 步，老的截到 200 字符），不是 token 级的
- `SummarizeStrategy` 存在但**从未在 native tool_use loop 中调用** — `runNativeToolUse` 的 messages 列表无限增长
- 没有 reactive compact — API 报 `prompt_too_long` 时直接失败
- 没有熔断机制

**影响**: 长对话场景下 native loop 必然因 messages 膨胀导致 API 报错或质量下降。

---

#### 2. 同步阻塞 LLM 调用（无 Streaming）

**Claude Code** (`src/services/tools/StreamingToolExecutor.ts`, 530 行):

- 工具**在 LLM streaming 过程中就开始执行** — LLM 还在生成下一个 tool_use 参数时，前一个已经开始跑了
- `StreamingToolExecutor.addTool()` 在 tool_use block 完整后立即入队执行
- 完整的并发控制：`partitionToolCalls()` 自动将 `isConcurrencySafe` 的工具并行执行，非安全工具串行
- `siblingAbortController` — 一个 Bash 工具出错后能立即取消同批次其他工具
- 支持 `discard()` — streaming fallback 时丢弃未完成结果

**我们的实现** (`pkg/agent/loop.go:170-239`):

- `ChatComplete` 是同步阻塞调用，等完整响应后才开始执行工具
- 工具执行是简单的顺序遍历 `for _, tu := range toolUses`
- 虽然 `ToolDispatcher` 有 middleware，但 native loop 直接用 `l.executor.Execute()`，没走 dispatcher
- Planner 模式的 `executeParallelToolsPB` 有并行执行，但 native 模式没有

**影响**: 用户在 LLM 思考时看到空白等待；工具串行执行浪费时间。

---

#### 3. Tool Result 硬截断 2000 字符

**Claude Code** (`src/constants/toolLimits.ts` + `src/utils/toolResultStorage.ts`, 1,040 行):

- 分层限制：
  - 单个工具结果：`DEFAULT_MAX_RESULT_SIZE_CHARS = 50,000`
  - 单个 token 限制：`MAX_TOOL_RESULT_TOKENS = 100,000`
  - 单条消息总量：`MAX_TOOL_RESULTS_PER_MESSAGE_CHARS = 200,000`（防止 N 个并行工具暴涨）
- **持久化而非截断**：超限时保存到磁盘文件，LLM 收到的是 `<persisted-output>` 标签包裹的预览 + 文件路径
- GrowthBook 动态调整：`tengu_satin_quoll` flag 可以在线调整每个工具的阈值
- Content Replacement State：跟踪哪些结果被替换了，支持 resume 时恢复

**我们的实现**:

- `truncate(output, 2000)` — 硬截断到 2000 字符，信息直接丢失
- 没有分层限制
- 2000 字符对于 Cypher 查询结果（可能返回大量节点/关系数据）远远不够

**影响**: 大查询结果信息丢失，LLM 基于不完整数据做分析。

---

### P1 — 严重差距

#### 4. System Prompt 只有 16 行硬编码

**Claude Code** (`src/constants/prompts.ts`, 914 行 + `systemPromptSections.ts`, 69 行):

- 分段构建：system prompt 由 20+ 个独立 section 组成，每个可以独立缓存或动态更新
  - `systemPromptSection(name, compute)` — 计算一次后缓存，直到 /clear 或 /compact
  - `DANGEROUS_uncachedSystemPromptSection()` — 每轮重新计算（会破坏 prompt cache，需注明原因）
- 动态 boundary：`SYSTEM_PROMPT_DYNAMIC_BOUNDARY` 将 prompt 分为静态部分（跨用户可全局缓存）和动态部分
- 内容丰富度：包含身份介绍、安全指令（`CYBER_RISK_INSTRUCTION`）、代码风格指南（10+ 条）、工具使用指南、行为准则、语言偏好、MCP 指令、memory 系统说明、`system-reminder` 标签解释、输出风格配置等
- 环境感知：注入 OS 类型、版本、shell、cwd、git status、当前日期、model 名称、context window 信息

**我们的实现** (`pkg/agent/loop.go:478-493`):

- `buildNativeSystemPrompt` 是 16 行硬编码中文字符串
- 只注入 `project_id`
- 没有分段机制、没有缓存优化、没有环境感知

**影响**: 分析质量受限于 prompt 质量，当前 prompt 没有给 LLM 足够的行为指导。

---

#### 5. Token 估算粗糙（字符 / 3）

**Claude Code** (`src/services/tokenEstimation.ts`, 495 行 + `src/utils/tokens.ts`):

- 真实 API 计数：首选 API 返回的 `usage.input_tokens + cache_creation_input_tokens + cache_read_input_tokens + output_tokens`
- 多后端 token counting：支持 Anthropic API 的 `countTokens`、AWS Bedrock 的 `CountTokensCommand`、Vertex AI 的 token counting
- 降级估算：API 不可用时使用 `roughTokenCountEstimationForMessages`
- 缓存感知：`cache_creation_input_tokens` 和 `cache_read_input_tokens` 都计入上下文窗口占用

**我们的实现** (`pkg/agent/compact.go:170-187`):

- `MessageTokenEstimator` 是 `totalChars / 3` 的粗略估算
- 不读取 API 返回的真实 usage
- 不区分 input/output/cache tokens

**影响**: 所有 budget 判断不准，可能过早停止或过晚触发 compact。

---

#### 6. max_tokens 无续接 / 无 Reactive Compact

**Claude Code** (`query.ts` 中的多处 recovery 逻辑):

- `prompt_too_long`：自动触发 reactive compact → 压缩后重试
- `max_output_tokens`：最多重试 3 次（`MAX_OUTPUT_TOKENS_RECOVERY_LIMIT=3`），每次自动续接
- Streaming fallback：streaming 失败后自动回退到非 streaming
- `FallbackTriggeredError`：捕获后使用 `fallbackModel`
- Rate limit：`withRetry.ts` 中有指数退避重试

**我们的实现**:

- `StopReasonMaxTokens` 打 warn 后继续下一轮（信息可能不完整）
- 没有 reactive compact
- 没有 streaming fallback
- 没有 rate limit 重试

**影响**: 长分析会截断，API 临时故障直接失败。

---

#### 7. Native Loop 未走 ToolDispatcher

**源码证据**: `loop.go:192` 直接调用 `l.executor.Execute(ctx, tu.ToolName, string(tu.Input))`，绕过了 `ToolDispatcher`。

**影响**: `middleware.go` 中定义的所有中间件（Logging、Metrics、Broadcast、Persist、Retry）在 native tool_use 模式下完全不生效。

---

#### 8. 工具并发控制只在 Planner 模式有

**Claude Code** (`src/services/tools/toolOrchestration.ts`, 188 行):

- `partitionToolCalls()` 将 tool 调用分为：连续的 `isConcurrencySafe` 工具并行执行 + 非安全工具串行
- 最大并发数可配：`CLAUDE_CODE_MAX_TOOL_USE_CONCURRENCY`（默认 10）

**我们的实现**:

- Planner 模式有 `executeParallelToolsPB`（基于 `plannedAction.Parallel`）
- Native 模式：`for _, tu := range toolUses` 顺序执行，没有并发

**影响**: native 模式下即使多个只读查询工具也必须串行等待。

---

### P2 — 明显差距

#### 9. 无 Prompt Cache 优化

**Claude Code**:

- `CacheSafeParams` 结构确保 fork 子代理和父代理共享 prompt cache
- system prompt 分为 static/dynamic 两段，static 段用全局 cache
- `promptCacheBreakDetection.ts` — 检测并告警 cache break 事件
- `notifyCompaction()` — compact 后重置 cache baseline
- fork 子代理继承 `renderedSystemPrompt` 字节确保缓存一致

**我们的实现**:

- `ChatCompletionRequest` 没有 `cache_control` 字段
- 每次请求从零构建 system prompt
- 子代理重新构建独立的 system prompt

**影响**: 每次 API 调用都重新处理完整 prompt，增加延迟和成本。

---

#### 10. 无 Extended Thinking

**Claude Code** (`src/utils/thinking.ts`, 162 行):

- 三种模式：`adaptive`（自适应）、`enabled`（固定 budget）、`disabled`
- Ultrathink：用户输入中包含 "ultrathink" 关键词时启用更深度思考
- thinking block 作为 `thinking` / `redacted_thinking` content block 出现
- 严格的 thinking rules：thinking block 必须在 assistant trajectory 生命周期内保留
- UI 渲染：thinking 内容可折叠显示

**我们的实现**:

- `ContentBlock` 没有 `thinking` 类型
- `ChatCompletionRequest` 没有 `thinking` 配置
- Planner 模式有 `reasoning` 字段但这是自定义的，不是 API 级的 extended thinking

**影响**: LLM 推理过程不透明，用户无法了解 Agent 的思考过程。

---

#### 11. 无 Micro-Compact（时间衰减工具结果）

**Claude Code** (`src/services/compact/microCompact.ts`, 530 行):

- 只压缩特定工具（Read、Bash、Grep、Glob 等）的历史结果
- 时间衰减策略：越老的结果被压缩得越厉害
- 有缓存版本（`cachedMicrocompact.ts`）避免重复计算
- 不需要 LLM 调用，纯规则基
- 可压缩工具白名单：`COMPACTABLE_TOOLS`

**我们的实现**:

- `TruncateStrategy` 是全局的字符截断，不区分工具类型
- 没有时间衰减概念

---

#### 12. 无 Memory 系统

**Claude Code** (`src/memdir/`, `src/utils/memory/`, `src/services/SessionMemory/`):

- MEMORY.md 入口文件（最多 200 行 / 25KB），指向单独的 memory 文件
- memory 类型：user、feedback、project、reference
- 自动记忆提取（`src/services/extractMemories/`）— 从对话中自动提取值得记住的信息
- Session Memory（`src/services/SessionMemory/`）— 会话级记忆，用于 compact 恢复
- Team Memory（`teamMemPaths.ts`）— 团队共享记忆
- 记忆搜索（`findRelevantMemories.ts`）— 每轮开始前 prefetch 相关记忆
- 记忆嵌入 system prompt（`loadMemoryPrompt`）

**我们的实现**:

- Session Relay 有 `ProgressSummary`，但这是一次性的交接摘要
- 没有持久化 memory 系统、跨会话记忆、自动记忆提取

---

#### 13. 无 Hooks 运行时配置

**Claude Code** (`src/services/tools/toolHooks.ts`, 650 行):

- PreToolUse hooks — 工具执行前：可以 allow/deny/ask、修改 input、注入额外上下文、阻止继续
- PostToolUse hooks — 工具执行后：可以修改 output、阻止继续、注入上下文
- PostToolUseFailure hooks — 工具失败后的专门 hook
- Hooks 来源：settings.json 配置、CLAUDE.md frontmatter、agent definition frontmatter
- 每个 hook 是 shell 命令或 JSON 脚本，运行时异步执行
- Hook 可以返回 `permissionBehavior`、`updatedInput`、`additionalContexts`、`preventContinuation`
- Hook 和权限系统交互：hook allow 不会绕过 deny rules（安全兜底）

**我们的实现** (`pkg/agent/middleware.go`, 219 行):

- 编译时注册的 Go 中间件：Logging、Metrics、Broadcast、Persist、Retry
- `Before()` 只能返回 error 阻止执行
- `After()` 只能修改 result/error
- 没有运行时可配置的 hook、没有 shell command hook、没有 input 修改能力

---

#### 14. 无 Tool Deferred Loading（Native Mode）

**Claude Code** (`src/tools/ToolSearchTool/`):

- 大量工具标记 `shouldDefer: true`，初始 prompt 不包含它们的 schema
- LLM 通过 ToolSearch 按关键词发现需要的工具
- 每个工具有 `searchHint` 方便匹配
- `alwaysLoad` 标记关键工具始终加载

**我们的实现** (`pkg/agent/context_manager.go:142-158`):

- `SelectToolsForPlanner` 有 progressive tool discovery 概念
- `search_tools` meta-tool 存在
- 但只在 Planner 模式用，native tool_use 模式直接发送所有工具定义
- 没有 `shouldDefer` / `alwaysLoad` 机制

---

#### 15. 消息类型贫乏

**Claude Code** 的消息类型极其丰富：

- `UserMessage`, `AssistantMessage` — 基础消息
- `SystemMessage`, `SystemLocalCommandMessage` — 系统消息（UI-only，不送 API）
- `AttachmentMessage` — 附件（memory、CLAUDE.md、hook 结果、agent listing 等）
- `ProgressMessage<T>` — 工具进度（泛型化，不同工具不同进度类型）
- `HookResultMessage` — Hook 执行结果
- `TombstoneMessage` — 被压缩/替换的消息占位符
- `SystemCompactBoundaryMessage` — compact 边界标记
- `ToolUseSummaryMessage` — 工具使用摘要
- `StreamEvent`, `RequestStartEvent` — 流式事件
- 每条消息有 `uuid`、`message.id`（API level）

**我们的实现** (`pkg/agent/messages.go`):

- `Message{Role, Content[]ContentBlock}` — 单一消息结构
- `ContentBlock` 只有 text、tool_use、tool_result 三种类型
- 没有 progress、attachment、tombstone、compact boundary 等
- 没有消息 UUID 追踪

---

#### 16. 无 Abort 层级控制

**Claude Code**:

- AbortController 层级：parent → child → sibling，精细的取消传播
- `createChildAbortController` — 子代理取消不影响父
- `siblingAbortController` — 同批次工具间取消传播（一个 Bash 失败，其余立即停止）
- 工具声明 `interruptBehavior()`: `cancel`（中断可取消）或 `block`（中断需等待）
- `setHasInterruptibleToolInProgress` — UI 层知道当前是否可以安全中断

**我们的实现**:

- `context.WithTimeout` — 粗粒度超时控制
- `IsCancelled` — 每轮开始时检查，不支持即时中断
- 没有 abort 层级传播、没有工具级中断策略

---

### P3 — 改进空间

#### 17. Sub-Agent 能力弱（无 Fork/Background/Resume/Memory）

**Claude Code** (`src/tools/AgentTool/`, 15 个文件):

- Fork 子代理（`forkSubagent.ts`）：继承父代理完整对话上下文和 system prompt，共享 prompt cache
- Named 子代理：每个定义有独立的 `agentType`, `tools`, `model`, `maxTurns`, `permissionMode`
- 子代理可以有自己的 MCP servers (`initializeAgentMcpServers`)
- 支持 background 异步执行（`<task-notification>` 模式通知完成）
- 子代理有 memory 系统（`agentMemory.ts`, `agentMemorySnapshot.ts`）
- 支持 resume/恢复（`resumeAgent.ts`）
- 子代理有 sidechain transcript 记录
- 权限可以 bubble 到父代理（`permissionMode: 'bubble'`）

**我们的实现** (`pkg/agent/subagent.go`, 196 行):

- `SpawnChild` — 同步执行，独立 session，工具可过滤
- `TaskBoard` — 简单的 in-memory 任务板
- 没有 fork、background、memory、resume、权限 bubble

---

#### 18. 无 Worktree 隔离

**Claude Code** (`src/utils/worktree.ts`, 1,519 行):

- 支持在独立 git worktree 中运行代理
- 代理可以在隔离副本中做破坏性操作而不影响主工作区
- 支持 worktree session 的创建、恢复、清理

**我们的实现**: 没有 worktree 概念。但我们当前场景是只读分析引擎，暂时不紧迫。

---

#### 19. 无安全分类器

**Claude Code** (`src/utils/permissions/bashClassifier.ts`, `yoloClassifier.ts`, `classifierDecision.ts`):

- Bash 命令在执行前经过安全分类器评估
- 分类器判断命令是否安全（只读 vs 写入 vs 危险）
- `auto` 模式下安全命令自动批准，危险命令需要用户确认
- 每个工具的 `toAutoClassifierInput()` 提供分类器信息
- `dangerousPatterns.ts` 定义危险命令模式

**我们的实现**: 所有工具直接执行。`IsReadOnly()` 声明了但没有在执行路径中检查。当前都是只读查询，暂不紧迫。

---

#### 20. 无 Skills 动态加载

**Claude Code** (`src/skills/`):

- 可复用的技能模块（commit、review-pr、pdf 等）
- 用户可通过 `/skill-name` 触发
- 技能可以有自定义的 system prompt、工具子集
- 支持从目录动态加载（`loadSkillsDir.ts`）
- 技能发现（`skillSearch/`）— LLM 自动发现并推荐技能

**我们的实现**:

- `Strategy` 有类似概念（预定义分析方案）
- 但 Strategy 是硬编码的步骤序列，没有动态加载、没有技能发现、没有用户自定义

---

#### 21. 无 File History

**Claude Code** (`src/utils/fileHistory.ts`, 1,115 行):

- 每次文件写入/编辑前自动创建 backup
- 维护 snapshot 链（每条消息对应一个 snapshot）
- 支持 diff 计算（insertions/deletions）
- 限制最多 100 个 snapshot
- 配合 `commitAttribution.ts` 做 git commit 归因

**我们的实现**: 没有文件变更追踪。当前场景不做文件修改，暂不紧迫。

---

#### 22. 无 Forked Agent（Cache 共享的子循环）

**Claude Code** (`src/utils/forkedAgent.ts`, 689 行):

- `runForkedAgent` — 在独立上下文中运行一个 query loop
- Prompt Cache 共享：fork 继承 `CacheSafeParams`（system prompt + tools + model）确保 API cache hit
- 用于多种场景：compact 摘要、agent summary、prompt suggestion、session memory 等
- fork 有独立的 abort controller、file state cache、denial tracking

**我们的实现**: 子代理创建全新的 `AgentLoop`，没有 cache 共享。compact/synthesis 都是直接 LLM 调用而非 agent loop。

---

#### 23. 无 Tool Use Summary

**Claude Code** (`src/services/toolUseSummary/`):

- 每轮结束后生成 tool use summary
- 摘要附加到下一轮对话中，帮助 LLM 理解前一轮发生了什么
- 特别有助于 compact 后的上下文恢复

**我们的实现**: 没有 tool use summary。compact 后 LLM 失去对前序步骤的感知。

---

#### 24. 无 Feature Flag 动态调优

**Claude Code** (`src/services/analytics/growthbook.js`):

- GrowthBook feature flag 体系——运行时动态开关功能
- 工具结果大小阈值可在线调整
- compact 策略可在线切换
- 新功能可灰度发布

**我们的实现**: 所有配置都是编译时或启动时确定的，不能在线调整。

---

#### 25. Task 系统简陋

**Claude Code** (`src/tasks/`):

- LocalAgentTask — 本地运行的 agent 子任务
- LocalShellTask — 后台 shell 任务
- RemoteAgentTask — 远程执行的 agent
- InProcessTeammateTask — 进程内协作
- DreamTask — 异步后台推理
- 每种 task 有独立的生命周期管理、进度报告、取消机制
- `<task-notification>` 模式异步通知完成

**我们的实现**: `TaskBoard` — 简单的 in-memory map（`AgentTask{ID, Description, Status, Result}`）。没有后台任务、远程任务、异步通知。

---

#### 26. 权限系统未实施

**Claude Code** (`src/types/permissions.ts` + `src/utils/permissions/`, 24 个文件):

- 6 种权限模式：`default`、`acceptEdits`、`bypassPermissions`、`dontAsk`、`plan`、`auto`
- 权限规则来源：userSettings、projectSettings、localSettings、flagSettings、policySettings、cliArg、command、session
- 每个工具实现 `checkPermissions()`，返回 allow/deny/ask
- `isDestructive()` 标记不可逆操作
- 权限可以 bubble 到父代理
- Denial tracking（`denialTracking.ts`）— 追踪拒绝次数，达到阈值后调整行为

**我们的实现**: `Tool` 接口有 `IsReadOnly()` 和 `IsConcurrencySafe()` 但没有在执行路径中检查。

---

#### 27. Tool 接口丰富度不足

**Claude Code** (`src/Tool.ts`, 792 行，单个 Tool 类型定义):

| 能力 | Claude Code | Code Scalpel |
|------|------------|--------------|
| 基础元数据 | name, description, inputSchema | Name(), Description(), Parameters() |
| 权限检查 | checkPermissions() → allow/deny/ask | 无 |
| 破坏性标记 | isDestructive() | 无 |
| 中断行为 | interruptBehavior() → cancel/block | 无 |
| 搜索/读取分类 | isSearchOrReadCommand() | 无 |
| 延迟加载 | shouldDefer / alwaysLoad | 无 |
| 结果大小限制 | maxResultSizeChars | 无 |
| System Prompt 段落 | prompt() | 无 |
| UI 渲染 | renderToolUseMessage() / renderToolResultMessage() | 无 |
| 活动描述 | getActivityDescription() | 无 |
| 紧凑摘要 | getToolUseSummary() | 无 |
| 输入验证 | validateInput() | Validate() |
| 输入规范化 | backfillObservableInput() | 无 |
| 安全分类输入 | toAutoClassifierInput() | 无 |
| 结果截断检测 | isResultTruncated() | 无 |
| 等价输入判断 | inputsEquivalent() | 无 |
| 分组渲染 | renderGroupedToolUse() | 无 |
| 路径提取 | getPath() | 无 |
| 搜索提示 | searchHint | 无 |
| 别名 | aliases | 无 |
| Strict 模式 | strict | 无 |
| 权限匹配器 | preparePermissionMatcher() | 无 |

---

#### 28. 可观测性差距

**Claude Code** (`src/services/analytics/`):

- 结构化 `logEvent` 体系，每个关键路径有 telemetry event
- GrowthBook feature flag 体系
- OpenTelemetry 集成（`utils/telemetry/`）：session tracing、tool spans
- Perfetto tracing（`perfettoTracing.ts`）
- 每个 API 调用有 `requestId` 追踪

**我们的实现**:

- Prometheus metrics（`pkg/metrics/`）— 覆盖了 LLM 调用、工具调用、事件丢弃
- 但没有 feature flag、分布式 tracing、结构化 telemetry events

---

## 三、优先级总览

| 层级 | 差距项 | 严重度 | 工作量估算 |
|------|--------|--------|-----------|
| **P0** | Native loop 上下文无限增长 | 致命 | 中 |
| **P0** | 同步阻塞 LLM 调用（无 streaming） | 致命 | 中 |
| **P0** | Tool result 硬截断 2000 字符 | 严重 | 低 |
| **P1** | System prompt 只有 16 行硬编码 | 严重 | 低 |
| **P1** | Token 估算粗糙 | 严重 | 低 |
| **P1** | max_tokens 无续接 / 无 reactive compact | 严重 | 中 |
| **P1** | Native loop 未走 ToolDispatcher | 架构缺陷 | 低 |
| **P1** | 工具并发控制只在 Planner 模式有 | 严重 | 低 |
| **P2** | 无 Prompt Cache 优化 | 性能 | 中 |
| **P2** | 无 Extended Thinking | 功能 | 低 |
| **P2** | 无 Micro-Compact | 功能 | 中 |
| **P2** | 无 Memory 系统 | 功能 | 高 |
| **P2** | 无 Hooks 运行时配置 | 扩展性 | 中 |
| **P2** | 无 Tool Deferred Loading（native mode） | 性能 | 低 |
| **P2** | 消息类型贫乏 | 架构 | 中 |
| **P2** | 无 Abort 层级控制 | 可靠性 | 中 |
| **P3** | Sub-agent 能力弱 | 功能 | 高 |
| **P3** | 无 Worktree 隔离 | 功能 | 当前不紧迫 |
| **P3** | 无安全分类器 | 安全 | 当前不紧迫 |
| **P3** | 无 Skills 动态加载 | 扩展性 | 中 |
| **P3** | 无 File History | 功能 | 当前不紧迫 |
| **P3** | 无 Forked Agent | 架构 | 中 |
| **P3** | 无 Tool Use Summary | 质量 | 低 |
| **P3** | 无 Feature Flag | 运维 | 中 |
| **P3** | Task 系统简陋 | 功能 | 高 |
| **P3** | 权限系统未实施 | 安全 | 当前不紧迫 |
| **P3** | Tool 接口丰富度不足 | 架构 | 中 |
| **P3** | 可观测性差距 | 运维 | 中 |

---

## 四、建议实施路径

### 第一阶段：修复致命问题（P0）

1. Native loop 集成 auto-compact（基于 API 返回的 token usage）
2. 实现 streaming `ChatCompletionProvider`（返回 channel/reader）
3. Tool result 分层限制 + 持久化（参考 Claude Code 的 50K/100K/200K 体系）

### 第二阶段：提升质量（P1）

4. 重构 System Prompt（分段构建、环境感知、工具使用指南）
5. 使用 API 真实 token usage 替代字符估算
6. 实现 max_tokens 续接 + reactive compact
7. Native loop 走 ToolDispatcher + 并发工具执行

### 第三阶段：完善架构（P2）

8. Prompt Cache 优化
9. Extended Thinking 支持
10. Micro-Compact 时间衰减策略
11. 丰富消息类型体系
12. Abort 层级控制

### 第四阶段：功能扩展（P3）

13. Memory 系统
14. Hooks 运行时配置
15. Sub-agent 增强
16. Skills 动态加载
17. Feature Flag 体系
