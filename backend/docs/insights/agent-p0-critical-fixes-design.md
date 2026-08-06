# P0 致命差距修复设计方案

> **日期**: 2026-04-02  
> **前置文档**: `docs/insights/agent-gap-analysis-vs-claude-code.md`  
> **涉及模块**: `pkg/agent/`、`internal/config/`、前端 SSE 消费层  
> **优先级**: P0 — 不修复则长对话必崩、用户体验根本缺失

---

## 概览

P0 包含三项致命差距：

| 编号 | 差距 | 核心问题 |
|------|------|----------|
| P0-1 | Native loop 上下文无限增长 | 长对话 API 必报 `prompt_too_long` |
| P0-2 | 同步阻塞 LLM 调用（无 streaming） | 用户在 LLM 思考时看到空白等待 |
| P0-3 | Tool result 硬截断 2000 字符 | 大查询信息丢失，分析质量下降 |

---

## P0-1：Native Loop 上下文自动管理

### 1.1 问题分析

当前 `runNativeToolUse`（`loop.go:96-259`）的 `messages` 列表在每轮循环中只增不减：

```
messages = append(messages, assistantMsg)       // LLM 响应
messages = append(messages, Message{...toolResults}) // 工具结果
```

一个 10 轮对话，每轮工具结果平均 5,000 字符，累计就是 50,000+ 字符（约 16,000+ tokens）。超过 context window 后 API 直接报错。

`CheckBudget` 虽然存在，但它基于**累计消耗**而非**当前上下文窗口大小**，且触发 `BudgetCritical` 时只是粗暴 `break`，不做压缩。

### 1.2 设计方案

#### 1.2.1 新增 `ContextWindowManager`

替代当前的 `ContextManager`，核心职责：精确追踪上下文窗口占用，在阈值时自动压缩。

```go
// pkg/agent/context_window.go

// ContextWindowConfig 上下文窗口管理配置
type ContextWindowConfig struct {
    // 模型的上下文窗口大小（tokens）
    ContextWindowSize int
    // 预留给输出的 tokens
    ReservedOutputTokens int
    // 自动压缩触发阈值（有效窗口的百分比）
    AutoCompactThreshold float64 // 默认 0.85
    // 告警阈值
    WarningThreshold float64 // 默认 0.70
    // 阻塞阈值（必须压缩才能继续）
    BlockingThreshold float64 // 默认 0.95
    // 连续失败熔断次数
    MaxConsecutiveFailures int // 默认 3
}

// ContextWindowManager 管理上下文窗口
type ContextWindowManager struct {
    cfg                ContextWindowConfig
    lastKnownTokens    int    // 最近一次 API 返回的 token 用量
    consecutiveFailures int   // 连续压缩失败次数
    compactStrategies  []CompactStrategy // 分层压缩策略
}

// EffectiveWindowSize 返回有效窗口大小
func (m *ContextWindowManager) EffectiveWindowSize() int {
    return m.cfg.ContextWindowSize - m.cfg.ReservedOutputTokens
}

// UpdateTokenUsage 更新 token 用量（来自 API 响应的真实 usage）
func (m *ContextWindowManager) UpdateTokenUsage(promptTokens, completionTokens int) {
    m.lastKnownTokens = promptTokens + completionTokens
}

// ShouldCompact 判断是否需要压缩
func (m *ContextWindowManager) ShouldCompact() CompactAction {
    if m.consecutiveFailures >= m.cfg.MaxConsecutiveFailures {
        return CompactCircuitBreaker // 熔断，不再尝试
    }
    effective := m.EffectiveWindowSize()
    ratio := float64(m.lastKnownTokens) / float64(effective)
    switch {
    case ratio >= m.cfg.BlockingThreshold:
        return CompactBlocking // 必须压缩
    case ratio >= m.cfg.AutoCompactThreshold:
        return CompactAuto // 自动压缩
    case ratio >= m.cfg.WarningThreshold:
        return CompactWarning // 告警但继续
    default:
        return CompactNone
    }
}

type CompactAction int
const (
    CompactNone CompactAction = iota
    CompactWarning
    CompactAuto
    CompactBlocking
    CompactCircuitBreaker
)
```

#### 1.2.2 分层压缩策略

参考 Claude Code 的四层体系，我们实现三层（暂不做 session memory compact）：

**第一层：Micro-Compact（无 LLM 调用，纯规则）**

```go
// pkg/agent/compact_micro.go

// MicroCompactStrategy 基于规则压缩老旧工具结果
type MicroCompactStrategy struct {
    // 可压缩的工具名白名单
    CompactableTools map[string]bool
    // 保留最近 N 轮完整
    KeepRecentRounds int // 默认 3
    // 老旧结果的最大字符数
    MaxOldResultChars int // 默认 500
}

func (s *MicroCompactStrategy) Name() string { return "micro" }

func (s *MicroCompactStrategy) Compact(ctx context.Context, messages []Message) ([]Message, error) {
    // 1. 按 assistant-tool 配对识别"轮次"
    // 2. 保留最近 KeepRecentRounds 轮完整
    // 3. 老旧轮次中，只压缩 CompactableTools 白名单内的工具结果
    // 4. 压缩方式：截断到 MaxOldResultChars + "[结果已压缩，如需完整数据请重新查询]"
    // 5. 保留所有 error 结果完整
}
```

**第二层：Truncate-Compact（无 LLM 调用，更激进）**

复用现有 `TruncateStrategy`，增加按工具类型区分的截断长度。

**第三层：Summarize-Compact（Fork 子代理做 LLM 摘要）**

改进现有 `SummarizeStrategy`，使用更精细的 prompt：

```go
// pkg/agent/compact_summarize.go

func (s *SummarizeStrategy) Compact(ctx context.Context, messages []Message) ([]Message, error) {
    // 1. 将 messages 按 API round 分组（参考 Claude Code 的 grouping.ts）
    // 2. 保留最近 4 条消息完整
    // 3. 对老旧消息构建摘要 prompt：
    //    - 要求保留：文件名、函数名、指标值、关键数据
    //    - 要求分析：已完成的步骤、关键发现、未完成的任务
    //    - 使用 <analysis> + <summary> 两段式输出
    // 4. 调用 LLM 生成摘要
    // 5. 构建压缩后的消息：[上下文摘要] + 最近消息
}
```

#### 1.2.3 集成到 Native Loop

在 `runNativeToolUse` 的每轮循环中，`ChatComplete` 返回后：

```go
// loop.go — runNativeToolUse 修改

// 更新真实 token 用量
l.contextWindowMgr.UpdateTokenUsage(result.PromptTokens, result.CompletionTokens)

// 检查是否需要压缩
compactAction := l.contextWindowMgr.ShouldCompact()
switch compactAction {
case CompactAuto, CompactBlocking:
    compacted, err := l.contextWindowMgr.RunCompact(ctx, messages)
    if err != nil {
        slog.Warn("agent: compact failed", "error", err)
        l.contextWindowMgr.RecordFailure()
    } else {
        messages = compacted
        l.contextWindowMgr.RecordSuccess()
        l.events.emit(sessionID, Event{Type: "compact", Data: map[string]any{
            "strategy": compactResult.Strategy,
            "before_tokens": compactResult.BeforeTokens,
            "after_tokens": compactResult.AfterTokens,
        }})
    }
case CompactCircuitBreaker:
    slog.Warn("agent: compact circuit breaker tripped, stopping")
    break
}
```

#### 1.2.4 Reactive Compact（API 报错后自动压缩重试）

在 `ChatComplete` 返回错误时，检查是否为 `prompt_too_long`：

```go
if err != nil && isPromptTooLongError(err) {
    slog.Info("agent: prompt_too_long, attempting reactive compact")
    compacted, compactErr := l.contextWindowMgr.RunCompact(ctx, messages)
    if compactErr == nil {
        messages = compacted
        round-- // 重试当前轮
        continue
    }
}
```

#### 1.2.5 配置扩展

```go
// internal/config/config.go — AgentConfig 新增字段

type AgentConfig struct {
    // ... 现有字段 ...
    ContextWindowSize    int     `env:"AGENT_CONTEXT_WINDOW" envDefault:"200000"`
    ReservedOutputTokens int     `env:"AGENT_RESERVED_OUTPUT" envDefault:"20000"`
    AutoCompactThreshold float64 `env:"AGENT_AUTO_COMPACT_THRESHOLD" envDefault:"0.85"`
    CompactMaxRetries    int     `env:"AGENT_COMPACT_MAX_RETRIES" envDefault:"3"`
}
```

#### 1.2.6 前端事件

新增 SSE 事件类型：

```json
{"type": "compact_start", "data": {"strategy": "micro"}}
{"type": "compact_end", "data": {"strategy": "micro", "tokens_freed": 15000}}
{"type": "context_warning", "data": {"percent_used": 75, "tokens_remaining": 50000}}
```

---

## P0-2：Streaming LLM 调用与流式工具执行

### 2.1 问题分析

当前 `ChatCompletionProvider.ChatComplete` 是同步阻塞接口：

```go
ChatComplete(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error)
```

用户在 LLM 生成期间（可能数十秒）看不到任何输出。Claude Code 的方案是：
1. LLM 输出逐 token 流式推送
2. tool_use block 完成后立即开始执行（不等整个响应完成）

### 2.2 设计方案

#### 2.2.1 新增 `StreamingChatCompletionProvider` 接口

```go
// pkg/agent/types.go

// StreamEvent 流式事件
type StreamEvent struct {
    Type string // "text_delta", "tool_use_start", "tool_use_delta", "tool_use_end",
                // "thinking_delta", "message_start", "message_end", "content_block_stop"
    
    // text_delta
    Text string
    
    // tool_use_*
    ToolUseID string
    ToolName  string
    InputJSON string // partial JSON for delta, full JSON for end
    
    // thinking_delta
    ThinkingText string
    
    // message_end
    StopReason       StopReason
    PromptTokens     int
    CompletionTokens int
}

// StreamingChatCompletionProvider 流式对话补全
type StreamingChatCompletionProvider interface {
    ChatCompletionProvider // 向后兼容

    // ChatCompleteStream 返回一个事件 channel
    ChatCompleteStream(ctx context.Context, req ChatCompletionRequest) (<-chan StreamEvent, error)

    // SupportsStreaming 是否支持流式
    SupportsStreaming() bool
}
```

#### 2.2.2 流式 Native Loop

```go
// pkg/agent/loop_streaming.go

func (l *AgentLoop) runStreamingNativeToolUse(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
    streamLLM := l.llm.(StreamingChatCompletionProvider)
    
    // ... 初始化 ...
    
    for round := 0; round < l.cfg.MaxSteps; round++ {
        // ... 取消/超时检查 ...
        
        // 流式调用 LLM
        eventCh, err := streamLLM.ChatCompleteStream(ctx, ChatCompletionRequest{...})
        if err != nil { /* 错误处理 */ }
        
        // 消费流式事件
        var assistantBlocks []ContentBlock
        pendingToolUses := make(map[string]*pendingToolUse) // ToolUseID -> 待执行
        
        for event := range eventCh {
            switch event.Type {
            case "text_delta":
                // 立即推送给前端
                l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": event.Text}})
                
            case "thinking_delta":
                l.events.emit(sessionID, Event{Type: "thinking_delta", Data: map[string]string{"text": event.ThinkingText}})
                
            case "tool_use_start":
                pendingToolUses[event.ToolUseID] = &pendingToolUse{
                    ID:   event.ToolUseID,
                    Name: event.ToolName,
                }
                l.events.emit(sessionID, Event{Type: "tool_use_start", Data: map[string]any{
                    "tool_use_id": event.ToolUseID,
                    "tool_name":   event.ToolName,
                }})
                
            case "tool_use_end":
                // tool_use 参数完整了，立即开始执行
                tu := pendingToolUses[event.ToolUseID]
                tu.Input = event.InputJSON
                tu.Done = true
                go l.executeStreamingTool(ctx, sessionID, tu, &stepNum)
                
            case "message_end":
                // 更新 token 用量
                l.contextWindowMgr.UpdateTokenUsage(event.PromptTokens, event.CompletionTokens)
                // 检查 stop reason
                // ...
            }
        }
        
        // 等待所有工具执行完成
        // 收集结果，构建下一轮 messages
    }
}
```

#### 2.2.3 流式工具执行器

参考 Claude Code 的 `StreamingToolExecutor`，支持：

```go
// pkg/agent/streaming_executor.go

type StreamingToolExecutor struct {
    registry    *ToolRegistry
    dispatcher  *ToolDispatcher
    maxParallel int
    
    mu         sync.Mutex
    pending    []*trackedTool
    executing  int
    results    map[string]*toolResult // ToolUseID -> result
}

type trackedTool struct {
    ToolUseID string
    ToolName  string
    Input     string
    Status    string // "queued", "executing", "completed"
    IsConcurrencySafe bool
    Result    *toolResult
}

// AddTool 在 streaming 过程中添加工具到执行队列
func (e *StreamingToolExecutor) AddTool(tu *pendingToolUse) {
    tool, ok := e.registry.Get(tu.Name)
    if !ok { /* 返回错误结果 */ }
    
    tracked := &trackedTool{
        ToolUseID: tu.ID,
        ToolName:  tu.Name,
        Input:     tu.Input,
        Status:    "queued",
        IsConcurrencySafe: tool.IsConcurrencySafe(),
    }
    
    e.mu.Lock()
    e.pending = append(e.pending, tracked)
    e.mu.Unlock()
    
    e.tryExecuteNext()
}

// tryExecuteNext 按并发规则调度执行
func (e *StreamingToolExecutor) tryExecuteNext() {
    e.mu.Lock()
    defer e.mu.Unlock()
    
    for _, t := range e.pending {
        if t.Status != "queued" { continue }
        
        if t.IsConcurrencySafe {
            if e.executing < e.maxParallel {
                t.Status = "executing"
                e.executing++
                go e.execute(t)
            }
        } else {
            // 非并发安全的工具必须独占执行
            if e.executing == 0 {
                t.Status = "executing"
                e.executing++
                go e.execute(t)
            }
            break // 后面的都要等
        }
    }
}
```

#### 2.2.4 降级策略

如果 LLM Provider 不支持 streaming，自动降级到同步模式：

```go
func (l *AgentLoop) RunFreeForm(ctx context.Context, ...) {
    if streamLLM, ok := l.llm.(StreamingChatCompletionProvider); ok && streamLLM.SupportsStreaming() {
        l.runStreamingNativeToolUse(ctx, ...)
    } else if l.SupportsNativeToolUse() {
        l.runNativeToolUse(ctx, ...)
    } else {
        l.runPlannerBased(ctx, ...)
    }
}
```

---

## P0-3：Tool Result 分层限制与持久化

### 3.1 问题分析

当前 `truncate(output, 2000)` 将所有工具结果硬截断到 2000 字符。对于 Cypher 查询结果（可能返回数十个节点的详细信息），2000 字符远远不够，LLM 基于不完整数据做分析。

### 3.2 设计方案

#### 3.2.1 新增 `ToolResultBudget`

```go
// pkg/agent/tool_result_budget.go

// ToolResultLimits 工具结果限制配置
type ToolResultLimits struct {
    // 单个工具结果最大字符数（超过则持久化到磁盘）
    DefaultMaxResultChars int // 默认 50,000
    // 单条消息（一批并行工具结果）的总字符数上限
    MaxPerMessageChars int // 默认 200,000
    // 持久化时预览的字符数
    PreviewChars int // 默认 2,000
}

// ToolResultManager 管理工具结果大小
type ToolResultManager struct {
    limits    ToolResultLimits
    storePath string // 持久化存储路径
}

// ProcessResult 处理单个工具结果
// 如果超限，持久化到磁盘并返回预览
func (m *ToolResultManager) ProcessResult(sessionID uuid.UUID, toolUseID, toolName, output string) (string, error) {
    if len(output) <= m.limits.DefaultMaxResultChars {
        return output, nil // 不超限，直接返回
    }
    
    // 超限：持久化到磁盘
    filePath, err := m.persistToFile(sessionID, toolUseID, output)
    if err != nil {
        // 持久化失败，降级为截断
        return output[:m.limits.PreviewChars] + "\n...[结果已截断，原始长度: " + 
            strconv.Itoa(len(output)) + " 字符]", nil
    }
    
    // 返回预览 + 文件路径
    preview := output[:m.limits.PreviewChars]
    return fmt.Sprintf("<tool-result-preview>\n%s\n...\n[完整结果已保存至: %s，共 %d 字符]\n"+
        "如需查看完整数据，可使用 get_persisted_result 工具读取。\n</tool-result-preview>",
        preview, filePath, len(output)), nil
}

// ProcessBatch 处理一批并行工具结果，确保总量不超限
func (m *ToolResultManager) ProcessBatch(sessionID uuid.UUID, results []toolResultEntry) ([]toolResultEntry, error) {
    totalChars := 0
    for _, r := range results {
        totalChars += len(r.Output)
    }
    
    if totalChars <= m.limits.MaxPerMessageChars {
        return results, nil // 总量不超限
    }
    
    // 按大小降序排列，优先持久化最大的结果
    // 直到总量降到限制以下
    sorted := sortByOutputSize(results)
    for i := range sorted {
        if totalChars <= m.limits.MaxPerMessageChars { break }
        
        processed, err := m.ProcessResult(sessionID, sorted[i].ToolUseID, sorted[i].ToolName, sorted[i].Output)
        if err == nil {
            totalChars -= len(sorted[i].Output)
            totalChars += len(processed)
            sorted[i].Output = processed
        }
    }
    
    return sorted, nil
}

func (m *ToolResultManager) persistToFile(sessionID uuid.UUID, toolUseID, output string) (string, error) {
    dir := filepath.Join(m.storePath, sessionID.String(), "tool-results")
    if err := os.MkdirAll(dir, 0755); err != nil {
        return "", err
    }
    
    filePath := filepath.Join(dir, toolUseID+".txt")
    if err := os.WriteFile(filePath, []byte(output), 0644); err != nil {
        return "", err
    }
    return filePath, nil
}
```

#### 3.2.2 Tool 接口扩展

在 `Tool` 接口中添加可选的结果大小声明：

```go
// pkg/agent/tool.go — 新增可选接口

// ToolWithResultLimit 工具可以声明自己的结果大小限制
type ToolWithResultLimit interface {
    Tool
    // MaxResultSizeChars 返回该工具结果的最大字符数
    // 返回 0 表示使用系统默认值
    // 返回 math.MaxInt 表示永不持久化（如源码读取工具，避免循环）
    MaxResultSizeChars() int
}
```

#### 3.2.3 集成到 Loop

替换现有的 `truncate(output, 2000)` 调用：

```go
// loop.go — runNativeToolUse 中的工具结果处理

// 之前：
// output = truncate(output, 2000)

// 之后：
processed, _ := l.resultMgr.ProcessResult(sessionID, tu.ToolUseID, tu.ToolName, output)
output = processed
```

#### 3.2.4 新增 `get_persisted_result` 元工具

允许 LLM 读取被持久化的完整结果：

```go
// pkg/agent/tools/get_persisted_result.go

type GetPersistedResultTool struct {
    StorePath string
}

func (t *GetPersistedResultTool) Name() string { return "get_persisted_result" }
func (t *GetPersistedResultTool) Description() string {
    return "读取之前被持久化的完整工具结果。当工具返回的数据量过大时，" +
        "系统会自动将完整结果保存到磁盘并只返回预览。使用此工具可以读取完整数据。"
}

func (t *GetPersistedResultTool) Execute(ctx context.Context, args map[string]any) (any, error) {
    filePath := getString(args, "file_path")
    offset := getInt(args, "offset", 0)
    limit := getInt(args, "limit", 10000)
    
    data, err := os.ReadFile(filePath)
    if err != nil { return nil, err }
    
    // 支持分段读取
    content := string(data)
    if offset > 0 && offset < len(content) {
        content = content[offset:]
    }
    if limit > 0 && limit < len(content) {
        content = content[:limit] + fmt.Sprintf("\n...[还有 %d 字符未显示]", len(content)-limit)
    }
    return content, nil
}
```

---

## 变更清单总览

| 文件 | 操作 | 说明 |
|------|------|------|
| `pkg/agent/context_window.go` | 新建 | ContextWindowManager |
| `pkg/agent/compact_micro.go` | 新建 | MicroCompactStrategy |
| `pkg/agent/compact_summarize.go` | 重构 | 改进 SummarizeStrategy |
| `pkg/agent/tool_result_budget.go` | 新建 | ToolResultManager |
| `pkg/agent/streaming_executor.go` | 新建 | StreamingToolExecutor |
| `pkg/agent/loop_streaming.go` | 新建 | 流式 native loop |
| `pkg/agent/loop.go` | 修改 | 集成 context window 管理、结果预算 |
| `pkg/agent/types.go` | 修改 | 新增 StreamEvent、StreamingChatCompletionProvider |
| `pkg/agent/tool.go` | 修改 | 新增 ToolWithResultLimit 接口 |
| `pkg/agent/messages.go` | 修改 | 新增 thinking content block 类型 |
| `pkg/agent/tools/get_persisted_result.go` | 新建 | 读取持久化结果的元工具 |
| `internal/config/config.go` | 修改 | AgentConfig 新增字段 |

---

## 兼容性影响

| 维度 | 影响 |
|------|------|
| API 接口 | 新增 SSE 事件类型（compact_start/end, context_warning, thinking_delta），前端需适配 |
| LLM Provider | 新增 `StreamingChatCompletionProvider` 接口，现有 provider 不受影响（降级到同步） |
| 工具接口 | `Tool` 接口不变，`ToolWithResultLimit` 是可选接口 |
| 配置 | 新增环境变量，全部有默认值，零配置可用 |
| 数据库 | 不涉及 |

---

## 回滚方案

每项改动都有降级路径：
- Context Window 管理：设置 `AGENT_CONTEXT_WINDOW=0` 禁用自动压缩
- Streaming：不实现 `StreamingChatCompletionProvider` 接口则自动降级到同步
- Tool Result Budget：设置 `DefaultMaxResultChars` 为极大值则不触发持久化
