# P1 严重差距修复设计方案

> **日期**: 2026-04-02  
> **前置文档**: `docs/insights/agent-gap-analysis-vs-claude-code.md`  
> **依赖**: P0 设计中的 `ContextWindowManager`、`StreamingChatCompletionProvider`  
> **涉及模块**: `pkg/agent/`、`internal/config/`、LLM Provider 层  
> **优先级**: P1 — 分析质量天花板、可靠性问题

---

## 概览

P1 包含五项严重差距：

| 编号 | 差距 | 核心问题 |
|------|------|----------|
| P1-1 | System Prompt 只有 16 行硬编码 | 分析质量受限于 prompt 质量 |
| P1-2 | Token 估算粗糙（字符 / 3） | 所有 budget 判断不准 |
| P1-3 | max_tokens 无续接 / 无 reactive compact | 长分析会截断 |
| P1-4 | Native loop 未走 ToolDispatcher | middleware 全部失效 |
| P1-5 | 工具并发控制只在 Planner 模式有 | native 模式工具串行 |

---

## P1-1：System Prompt 分段构建

### 1.1 问题分析

当前 `buildNativeSystemPrompt`（`loop.go:478-493`）是 16 行硬编码中文字符串，只注入 `project_id`。

Claude Code 的 system prompt 有 20+ 个独立 section，涵盖身份、安全、代码风格、工具使用指南、环境感知、memory 等。

### 1.2 设计方案

#### 1.2.1 System Prompt 分段框架

```go
// pkg/agent/system_prompt.go

// PromptSection 系统提示词的一个段落
type PromptSection struct {
    Name     string
    Compute  func(ctx *PromptContext) string // 返回空字符串则不包含
    Cacheable bool // true = 只计算一次; false = 每轮重新计算
}

// PromptContext 构建 prompt 时的上下文
type PromptContext struct {
    ProjectID     string
    Model         string
    ToolNames     []string
    ToolCount     int
    ContextWindow int
    StepNum       int
    TotalTokens   int
    // 动态上下文
    RelayContext  string // 接力会话上下文
    CustomPrompt  string // 用户自定义 prompt（来自 CardDeck.SynthesisPrompt）
}

// SystemPromptBuilder 分段构建 system prompt
type SystemPromptBuilder struct {
    sections []PromptSection
    cache    map[string]string // section name -> cached result
}

func NewSystemPromptBuilder() *SystemPromptBuilder {
    b := &SystemPromptBuilder{cache: make(map[string]string)}
    b.sections = []PromptSection{
        // === 静态段（可全局缓存）===
        {Name: "identity", Compute: buildIdentitySection, Cacheable: true},
        {Name: "workflow", Compute: buildWorkflowSection, Cacheable: true},
        {Name: "tool_usage", Compute: buildToolUsageSection, Cacheable: true},
        {Name: "output_format", Compute: buildOutputFormatSection, Cacheable: true},
        {Name: "safety", Compute: buildSafetySection, Cacheable: true},
        
        // === 动态段（每轮可能变化）===
        {Name: "environment", Compute: buildEnvironmentSection, Cacheable: false},
        {Name: "tools_available", Compute: buildToolsAvailableSection, Cacheable: false},
        {Name: "budget_hint", Compute: buildBudgetHintSection, Cacheable: false},
        {Name: "relay_context", Compute: buildRelaySection, Cacheable: false},
        {Name: "custom_prompt", Compute: buildCustomPromptSection, Cacheable: false},
    }
    return b
}

func (b *SystemPromptBuilder) Build(ctx *PromptContext) string {
    var parts []string
    for _, section := range b.sections {
        var content string
        if section.Cacheable {
            if cached, ok := b.cache[section.Name]; ok {
                content = cached
            } else {
                content = section.Compute(ctx)
                b.cache[section.Name] = content
            }
        } else {
            content = section.Compute(ctx)
        }
        if content != "" {
            parts = append(parts, content)
        }
    }
    return strings.Join(parts, "\n\n")
}

// Reset 清除缓存（compact 后调用）
func (b *SystemPromptBuilder) Reset() {
    b.cache = make(map[string]string)
}
```

#### 1.2.2 各 Section 实现

```go
// pkg/agent/system_prompt_sections.go

func buildIdentitySection(ctx *PromptContext) string {
    return `# 身份

你是 Code Scalpel 智能代码分析引擎。你通过调用工具从知识图谱中收集数据，分析代码结构、依赖关系、复杂度等维度，最终生成结构化的分析报告。

你的核心能力：
- 代码架构分析（包结构、模块依赖、循环依赖检测）
- 代码质量评估（复杂度、死代码、耦合度）
- 变更影响分析（调用链追踪、接口实现关系）
- 并发安全检查（goroutine 启动点、字段写冲突）
- 自由问答（基于知识图谱回答任意代码相关问题）`
}

func buildWorkflowSection(ctx *PromptContext) string {
    return `# 工作方式

1. **理解问题**：分析用户的分析目标，确定需要收集哪些数据
2. **收集数据**：调用合适的工具获取信息。优先使用信息量大的工具（如 list_packages、get_call_hotspots）减少调用次数
3. **深入分析**：根据初步数据决定是否需要更多信息，如有需要继续调用工具
4. **生成报告**：收集到足够信息后，生成结构化的 Markdown 分析报告

## 注意事项
- 不要重复调用相同参数的工具
- 当需要查找具体实体时，先用 search_entities 搜索
- 如果工具返回结果被截断（显示"已压缩"或"已保存至文件"），可通过 get_persisted_result 读取完整数据
- 遇到工具调用失败时，分析错误原因，尝试调整参数重试或换用其他工具`
}

func buildToolUsageSection(ctx *PromptContext) string {
    return `# 工具使用策略

## 推荐的分析起点
- **了解项目结构**：先调用 list_packages 获取全局视图
- **查找特定代码**：用 search_entities 按名称搜索
- **分析调用关系**：用 get_callers / get_callees / get_call_path
- **评估代码质量**：用 get_complexity_report / detect_dead_code / get_coupling_report
- **检查安全问题**：用 get_goroutine_launches / detect_write_conflicts / detect_circular_deps

## 效率原则
- 可以一次调用多个独立的工具（它们会并行执行）
- 避免逐个查询单个实体，优先使用批量查询工具
- 如果已有足够信息得出结论，不必继续查询`
}

func buildOutputFormatSection(ctx *PromptContext) string {
    return `# 输出格式

最终报告请使用中文，格式为 Markdown，包含：
- 清晰的标题层级
- 关键发现用列表或表格呈现
- 具体的函数名、文件名、数值数据
- 可操作的改进建议（而非笼统的建议）
- 如适用，给出优先级排序`
}

func buildSafetySection(ctx *PromptContext) string {
    return `# 安全与准确性

- 所有结论必须有工具返回的数据支撑，不要凭空推测
- 如果数据不足以支撑某个结论，明确说明"数据不足，建议进一步分析"
- 区分"静态结构分析结论"和"运行时行为推测"`
}

func buildEnvironmentSection(ctx *PromptContext) string {
    return fmt.Sprintf(`# 环境信息

- 当前项目 ID：%s
- 分析模型：%s
- 所有工具都需要 project_id 参数，当前项目 ID 是：%s
- 可用工具数量：%d`,
        ctx.ProjectID, ctx.Model, ctx.ProjectID, ctx.ToolCount)
}

func buildToolsAvailableSection(ctx *PromptContext) string {
    if ctx.ToolCount <= 15 {
        return "" // 工具数量少时不需要额外提示
    }
    return fmt.Sprintf(`# 工具发现

当前共有 %d 个工具可用。如果需要的功能不在已列出的工具中，可使用 search_tools 按关键词搜索更多工具。`, ctx.ToolCount)
}

func buildBudgetHintSection(ctx *PromptContext) string {
    if ctx.TotalTokens == 0 || ctx.ContextWindow == 0 {
        return ""
    }
    pct := float64(ctx.TotalTokens) * 100 / float64(ctx.ContextWindow)
    if pct < 70 {
        return ""
    }
    if pct >= 90 {
        return fmt.Sprintf("# 上下文预算警告\n\n上下文窗口已使用 %.0f%%。请立即基于已有信息生成报告。", pct)
    }
    return fmt.Sprintf("# 上下文预算提示\n\n上下文窗口已使用 %.0f%%。请尽快收集剩余关键信息，准备生成报告。", pct)
}

func buildRelaySection(ctx *PromptContext) string {
    if ctx.RelayContext == "" {
        return ""
    }
    return "# 接力会话上下文\n\n" + ctx.RelayContext
}

func buildCustomPromptSection(ctx *PromptContext) string {
    if ctx.CustomPrompt == "" {
        return ""
    }
    return "# 分析要求\n\n" + ctx.CustomPrompt
}
```

#### 1.2.3 集成到 AgentLoop

```go
// loop.go 修改

type AgentLoop struct {
    // ... 现有字段 ...
    promptBuilder *SystemPromptBuilder // 新增
}

func NewAgentLoop(...) *AgentLoop {
    return &AgentLoop{
        // ...
        promptBuilder: NewSystemPromptBuilder(),
    }
}

// buildNativeSystemPrompt 替换现有实现
func (l *AgentLoop) buildNativeSystemPrompt(projectID string, totalTokens int) string {
    return l.promptBuilder.Build(&PromptContext{
        ProjectID:     projectID,
        Model:         l.model,
        ToolNames:     l.registry.Names(),
        ToolCount:     l.registry.Len(),
        ContextWindow: l.cfg.ContextWindowSize,
        TotalTokens:   totalTokens,
    })
}
```

---

## P1-2：基于 API 真实 Usage 的 Token 计数

### 2.1 问题分析

当前 `MessageTokenEstimator`（`compact.go:170-187`）使用 `totalChars / 3`，对中英文混合内容误差极大。而 API 每次请求都返回真实的 token usage。

### 2.2 设计方案

#### 2.2.1 Token 使用追踪器

```go
// pkg/agent/token_tracker.go

// TokenUsage API 返回的真实 token 用量
type TokenUsage struct {
    InputTokens              int
    OutputTokens             int
    CacheCreationInputTokens int
    CacheReadInputTokens     int
}

// ContextTokens 返回当前上下文窗口占用的 token 数
func (u TokenUsage) ContextTokens() int {
    return u.InputTokens + u.CacheCreationInputTokens + u.CacheReadInputTokens + u.OutputTokens
}

// TokenTracker 追踪真实 token 用量
type TokenTracker struct {
    mu           sync.Mutex
    lastUsage    *TokenUsage // 最近一次 API 返回的 usage
    totalInput   int         // 累计 input tokens
    totalOutput  int         // 累计 output tokens
    totalCost    float64     // 累计成本（可选）
}

func NewTokenTracker() *TokenTracker {
    return &TokenTracker{}
}

// Update 更新 token 用量（每次 API 调用后）
func (t *TokenTracker) Update(usage TokenUsage) {
    t.mu.Lock()
    defer t.mu.Unlock()
    t.lastUsage = &usage
    t.totalInput += usage.InputTokens
    t.totalOutput += usage.OutputTokens
}

// LastContextTokens 返回最近一次 API 调用的上下文窗口占用
func (t *TokenTracker) LastContextTokens() int {
    t.mu.Lock()
    defer t.mu.Unlock()
    if t.lastUsage == nil {
        return 0
    }
    return t.lastUsage.ContextTokens()
}

// EstimateTokens 降级估算（API usage 不可用时）
// 使用分层估算：中文约 1.5 字符/token，英文约 4 字符/token
func EstimateTokens(text string) int {
    chineseChars := 0
    otherChars := 0
    for _, r := range text {
        if r >= 0x4E00 && r <= 0x9FFF {
            chineseChars++
        } else {
            otherChars++
        }
    }
    return int(float64(chineseChars)/1.5) + otherChars/4
}
```

#### 2.2.2 扩展 ChatCompletionResult

```go
// types.go — ChatCompletionResult 新增字段

type ChatCompletionResult struct {
    // ... 现有字段 ...
    
    // 真实 token usage（来自 API）
    Usage *TokenUsage
}
```

#### 2.2.3 集成到 ContextWindowManager

`ContextWindowManager`（P0-1 设计）改为使用 `TokenTracker`：

```go
func (m *ContextWindowManager) UpdateFromAPIResponse(result *ChatCompletionResult) {
    if result.Usage != nil {
        m.tokenTracker.Update(*result.Usage)
        m.lastKnownTokens = result.Usage.ContextTokens()
    } else {
        // 降级：使用 prompt + completion tokens
        m.lastKnownTokens = result.PromptTokens + result.CompletionTokens
    }
}
```

---

## P1-3：max_tokens 续接与 Reactive Compact

### 3.1 问题分析

当前 `StopReasonMaxTokens` 只打一个 warn 日志。Claude Code 会自动续接最多 3 次。

### 3.2 设计方案

#### 3.2.1 max_tokens 续接

```go
// loop.go — runNativeToolUse 中 StopReason 处理修改

const maxOutputTokensRecoveryLimit = 3

// 在循环外新增计数器
var maxTokensRecoveryCount int

// StopReason 处理中新增
case StopReasonMaxTokens:
    maxTokensRecoveryCount++
    if maxTokensRecoveryCount > maxOutputTokensRecoveryLimit {
        slog.Warn("agent: max_tokens recovery limit reached", "session_id", sessionID)
        finalText := ExtractText(result.Content)
        _ = l.store.SetSuccess(sessionID, finalText, stepNum)
        l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{
            Status: "success", Result: finalText,
        }})
        return
    }
    
    slog.Info("agent: max_tokens hit, auto-continuing",
        "session_id", sessionID, "recovery_count", maxTokensRecoveryCount)
    
    // 不 break，让循环继续（messages 已包含到目前为止的内容）
    // LLM 会从上次截断的地方继续
    l.events.emit(sessionID, Event{Type: "max_tokens_continue", Data: map[string]any{
        "recovery_count": maxTokensRecoveryCount,
    }})
    continue // 继续下一轮循环
```

#### 3.2.2 Reactive Compact

在 LLM 调用失败时检查错误类型：

```go
// loop.go — LLM 错误处理增强

if err != nil {
    if isPromptTooLongError(err) && !hasAttemptedReactiveCompact {
        hasAttemptedReactiveCompact = true
        slog.Info("agent: prompt_too_long, attempting reactive compact", "session_id", sessionID)
        
        compacted, compactErr := l.contextWindowMgr.RunCompact(ctx, messages)
        if compactErr == nil {
            messages = compacted
            l.events.emit(sessionID, Event{Type: "reactive_compact", Data: map[string]string{
                "reason": "prompt_too_long",
            }})
            continue // 用压缩后的 messages 重试
        }
        slog.Error("agent: reactive compact also failed", "error", compactErr)
    }
    
    if isRateLimitError(err) {
        retryAfter := extractRetryAfter(err)
        slog.Info("agent: rate limited, waiting", "retry_after", retryAfter)
        select {
        case <-time.After(retryAfter):
            continue // 重试
        case <-ctx.Done():
            // 超时
        }
    }
    
    // 其他错误，正常失败
    _ = l.store.SetFailed(sessionID, fmt.Sprintf("LLM call failed: %v", err), stepNum)
    return
}

// 辅助函数
func isPromptTooLongError(err error) bool {
    msg := err.Error()
    return strings.Contains(msg, "prompt_too_long") ||
        strings.Contains(msg, "prompt is too long") ||
        strings.Contains(msg, "context_length_exceeded")
}

func isRateLimitError(err error) bool {
    msg := err.Error()
    return strings.Contains(msg, "rate_limit") || strings.Contains(msg, "429")
}
```

---

## P1-4：Native Loop 集成 ToolDispatcher

### 4.1 问题分析

`loop.go:192` 直接调用 `l.executor.Execute()`，绕过了 `ToolDispatcher`，导致所有 middleware（Logging、Metrics、Broadcast、Persist、Retry）在 native 模式下失效。

### 4.2 设计方案

#### 4.2.1 AgentLoop 新增 ToolDispatcher

```go
// loop.go — AgentLoop 修改

type AgentLoop struct {
    // ... 现有字段 ...
    dispatcher *ToolDispatcher // 新增：带中间件的工具分发器
}

func NewAgentLoop(...) *AgentLoop {
    dispatcher := NewToolDispatcher(registry)
    dispatcher.Use(&LoggingMiddleware{})
    dispatcher.Use(NewMetricsMiddleware())
    // Broadcast 和 Persist 中间件在每个 session 开始时动态绑定
    
    return &AgentLoop{
        // ...
        dispatcher: dispatcher,
    }
}
```

#### 4.2.2 Native Loop 使用 Dispatcher

```go
// loop.go — runNativeToolUse 中的工具执行修改

// 之前：
// output, execErr := l.executor.Execute(ctx, tu.ToolName, string(tu.Input))

// 之后：
var args map[string]any
if err := json.Unmarshal(tu.Input, &args); err != nil {
    output = fmt.Sprintf(`{"error":"invalid tool args: %s"}`, err.Error())
    isError = true
} else {
    result, execErr := l.dispatcher.Dispatch(ctx, tu.ToolName, args)
    if execErr != nil {
        output = fmt.Sprintf(`{"error":"%s"}`, truncate(execErr.Error(), 500))
        isError = true
    } else {
        // 将结果序列化为 string
        switch v := result.(type) {
        case string:
            output = v
        default:
            jsonBytes, _ := json.Marshal(v)
            output = string(jsonBytes)
        }
    }
}
```

#### 4.2.3 Session 级中间件绑定

```go
// 在 runNativeToolUse 开始时绑定 session 级中间件
broadcastMW := &BroadcastMiddleware{Events: l.events, SessionID: sessionID, StepNum: &stepNum}
persistMW := &PersistMiddleware{Store: l.store, SessionID: sessionID, StepNum: &stepNum}

sessionDispatcher := l.dispatcher.Clone() // 克隆基础 dispatcher
sessionDispatcher.Use(broadcastMW)
sessionDispatcher.Use(persistMW)
```

需要给 `ToolDispatcher` 加一个 `Clone()` 方法：

```go
func (d *ToolDispatcher) Clone() *ToolDispatcher {
    clone := NewToolDispatcher(d.registry)
    clone.middlewares = append(clone.middlewares, d.middlewares...)
    return clone
}
```

---

## P1-5：Native 模式并发工具执行

### 5.1 问题分析

当前 native loop 的 `for _, tu := range toolUses` 是串行执行。Claude Code 的 `toolOrchestration.ts` 会将 `isConcurrencySafe` 的工具自动并行执行。

### 5.2 设计方案

#### 5.2.1 工具调用分区

```go
// pkg/agent/tool_partition.go

// toolCallBatch 一批工具调用
type toolCallBatch struct {
    Concurrent bool           // true = 可并行; false = 必须串行
    Calls      []ContentBlock // tool_use blocks
}

// PartitionToolCalls 将工具调用分为并行批和串行批
// 连续的 concurrency-safe 工具合并为一个并行批
// 非 concurrency-safe 工具各自为一个串行批
func PartitionToolCalls(toolUses []ContentBlock, registry *ToolRegistry) []toolCallBatch {
    var batches []toolCallBatch
    var currentConcurrent []ContentBlock
    
    for _, tu := range toolUses {
        tool, ok := registry.Get(tu.ToolName)
        isSafe := ok && tool.IsConcurrencySafe()
        
        if isSafe {
            currentConcurrent = append(currentConcurrent, tu)
        } else {
            // 先 flush 累积的并行批
            if len(currentConcurrent) > 0 {
                batches = append(batches, toolCallBatch{Concurrent: true, Calls: currentConcurrent})
                currentConcurrent = nil
            }
            // 非安全工具独立一批
            batches = append(batches, toolCallBatch{Concurrent: false, Calls: []ContentBlock{tu}})
        }
    }
    
    // flush 最后的并行批
    if len(currentConcurrent) > 0 {
        batches = append(batches, toolCallBatch{Concurrent: true, Calls: currentConcurrent})
    }
    
    return batches
}
```

#### 5.2.2 集成到 Native Loop

```go
// loop.go — StopReasonToolUse 处理修改

case StopReasonToolUse:
    toolUses := ExtractToolUses(result.Content)
    batches := PartitionToolCalls(toolUses, l.registry)
    
    var allResultBlocks []ContentBlock
    
    for _, batch := range batches {
        if batch.Concurrent && len(batch.Calls) > 1 {
            // 并行执行
            resultBlocks := l.executeToolsConcurrently(ctx, sessionID, &stepNum, batch.Calls)
            allResultBlocks = append(allResultBlocks, resultBlocks...)
        } else {
            // 串行执行
            for _, tu := range batch.Calls {
                resultBlock := l.executeToolStep(ctx, sessionID, &stepNum, tu)
                allResultBlocks = append(allResultBlocks, resultBlock)
            }
        }
    }
    
    messages = append(messages, Message{Role: RoleTool, Content: allResultBlocks})
```

```go
// 并行执行实现
func (l *AgentLoop) executeToolsConcurrently(ctx context.Context, sessionID uuid.UUID, stepNum *int, toolUses []ContentBlock) []ContentBlock {
    results := make([]ContentBlock, len(toolUses))
    var wg sync.WaitGroup
    
    maxParallel := l.cfg.MaxParallel
    if maxParallel <= 0 { maxParallel = 3 }
    sem := make(chan struct{}, maxParallel)
    
    for i, tu := range toolUses {
        wg.Add(1)
        i, tu := i, tu
        go func() {
            defer wg.Done()
            sem <- struct{}{}
            defer func() { <-sem }()
            
            *stepNum++
            sn := *stepNum
            results[i] = l.executeToolStep(ctx, sessionID, &sn, tu)
        }()
    }
    
    wg.Wait()
    return results
}
```

---

## 变更清单总览

| 文件 | 操作 | 说明 |
|------|------|------|
| `pkg/agent/system_prompt.go` | 新建 | SystemPromptBuilder 框架 |
| `pkg/agent/system_prompt_sections.go` | 新建 | 各 section 实现 |
| `pkg/agent/token_tracker.go` | 新建 | TokenTracker + TokenUsage |
| `pkg/agent/tool_partition.go` | 新建 | 工具调用分区逻辑 |
| `pkg/agent/loop.go` | 修改 | 集成 prompt builder、token tracker、dispatcher、并发、recovery |
| `pkg/agent/types.go` | 修改 | ChatCompletionResult 新增 Usage 字段 |
| `pkg/agent/middleware.go` | 修改 | ToolDispatcher 新增 Clone() |

---

## 兼容性影响

| 维度 | 影响 |
|------|------|
| API 接口 | 新增 SSE 事件（max_tokens_continue, reactive_compact） |
| LLM Provider | ChatCompletionResult 新增可选字段 Usage，不破坏现有 provider |
| 工具接口 | 无变化（IsConcurrencySafe 已声明，现在开始被使用） |
| 配置 | 无新增（复用 P0 中的 ContextWindowSize 等） |
