# P2 架构增强设计方案

> **日期**: 2026-04-02  
> **前置文档**: `docs/insights/agent-gap-analysis-vs-claude-code.md`  
> **依赖**: P0（ContextWindowManager, Streaming）、P1（TokenTracker, SystemPromptBuilder）  
> **涉及模块**: `pkg/agent/`、前端  
> **优先级**: P2 — 性能、功能完整度、架构合理性

---

## 概览

P2 包含八项明显差距：

| 编号 | 差距 | 核心价值 |
|------|------|----------|
| P2-1 | 无 Prompt Cache 优化 | 降低延迟和成本 |
| P2-2 | 无 Extended Thinking | LLM 推理透明度 |
| P2-3 | 无 Micro-Compact（时间衰减） | 上下文管理精细度 |
| P2-4 | 无 Memory 系统 | 跨会话知识积累 |
| P2-5 | 无 Hooks 运行时配置 | 用户可扩展性 |
| P2-6 | 无 Tool Deferred Loading（native） | 减少 token 浪费 |
| P2-7 | 消息类型贫乏 | UI 展示能力、架构扩展性 |
| P2-8 | 无 Abort 层级控制 | 取消操作精细度 |

---

## P2-1：Prompt Cache 优化

### 1.1 设计方案

#### 1.1.1 System Prompt 分段缓存标记

利用 Claude API 的 `cache_control` 特性，将 system prompt 分为可缓存和不可缓存段：

```go
// pkg/agent/types.go — 扩展 ChatCompletionRequest

type ChatCompletionRequest struct {
    // ... 现有字段 ...
    
    // SystemPromptBlocks 替代单一 SystemPrompt 字符串
    // 支持分段缓存控制
    SystemPromptBlocks []SystemPromptBlock
}

// SystemPromptBlock 带缓存控制的 prompt 段落
type SystemPromptBlock struct {
    Text         string `json:"text"`
    CacheControl string `json:"cache_control,omitempty"` // "ephemeral" 表示可缓存
}
```

#### 1.1.2 SystemPromptBuilder 生成缓存段

```go
// pkg/agent/system_prompt.go — Build 方法返回分段结果

func (b *SystemPromptBuilder) BuildBlocks(ctx *PromptContext) []SystemPromptBlock {
    var blocks []SystemPromptBlock
    var staticParts []string
    
    for _, section := range b.sections {
        content := b.computeSection(section, ctx)
        if content == "" { continue }
        
        if section.Cacheable {
            staticParts = append(staticParts, content)
        } else {
            // 先 flush 静态段
            if len(staticParts) > 0 {
                blocks = append(blocks, SystemPromptBlock{
                    Text:         strings.Join(staticParts, "\n\n"),
                    CacheControl: "ephemeral", // 标记为可缓存
                })
                staticParts = nil
            }
            // 动态段不缓存
            blocks = append(blocks, SystemPromptBlock{Text: content})
        }
    }
    
    if len(staticParts) > 0 {
        blocks = append(blocks, SystemPromptBlock{
            Text:         strings.Join(staticParts, "\n\n"),
            CacheControl: "ephemeral",
        })
    }
    
    return blocks
}
```

#### 1.1.3 LLM Provider 层适配

各 LLM provider 的 `ChatComplete` 实现将 `SystemPromptBlocks` 转换为对应 API 的 cache 格式。不支持 cache 的 provider 退化为拼接字符串。

---

## P2-2：Extended Thinking 支持

### 2.1 设计方案

#### 2.1.1 扩展 ContentBlock

```go
// pkg/agent/messages.go — ContentBlock 新增 thinking 类型

type ContentBlock struct {
    // ... 现有字段 ...
    
    // --- type=thinking ---
    ThinkingText string `json:"thinking,omitempty"`
    
    // --- type=redacted_thinking ---
    // （API 可能返回被审查的 thinking 块，需要保留占位）
    RedactedThinking bool `json:"redacted_thinking,omitempty"`
}

// StopReason 新增
const (
    // ... 现有 ...
    StopReasonThinking StopReason = "thinking" // 正在思考中（streaming 时）
)
```

#### 2.1.2 ThinkingConfig

```go
// pkg/agent/thinking.go

type ThinkingMode string

const (
    ThinkingDisabled ThinkingMode = "disabled"
    ThinkingEnabled  ThinkingMode = "enabled"
    ThinkingAdaptive ThinkingMode = "adaptive"
)

type ThinkingConfig struct {
    Mode         ThinkingMode
    BudgetTokens int // ThinkingEnabled 模式下的 token 预算
}

// DefaultThinkingConfig 返回默认配置
func DefaultThinkingConfig() ThinkingConfig {
    return ThinkingConfig{Mode: ThinkingAdaptive}
}
```

#### 2.1.3 ChatCompletionRequest 扩展

```go
type ChatCompletionRequest struct {
    // ... 现有字段 ...
    Thinking *ThinkingConfig
}
```

#### 2.1.4 Loop 中处理 thinking blocks

```go
// loop.go — 处理 LLM 响应中的 thinking blocks

for _, block := range result.Content {
    switch block.Type {
    case "thinking":
        l.events.emit(sessionID, Event{Type: "thinking", Data: map[string]string{
            "text": block.ThinkingText,
        }})
        // thinking blocks 保留在 messages 中（API 要求在 trajectory 内保留）
    case "redacted_thinking":
        // 保留占位但不展示内容
    }
}
```

#### 2.1.5 Thinking Rules

Claude API 对 thinking blocks 有严格规则：
1. 包含 thinking block 的消息必须在 `max_thinking_length > 0` 的请求中
2. thinking block 不能是消息的最后一个 block
3. thinking blocks 必须在 assistant trajectory 生命周期内保留

在 compact 时需要特殊处理：

```go
// compact 时的 thinking 处理
func stripThinkingForCompact(messages []Message) []Message {
    // 在 compact 摘要的消息中移除 thinking blocks
    // 因为 compact 后 trajectory 已结束
    // 但保留最近 trajectory 中的 thinking blocks
}
```

---

## P2-3：Micro-Compact 时间衰减策略

### 3.1 设计方案

在 P0 中定义了 `MicroCompactStrategy` 的框架。这里补充时间衰减的具体逻辑：

```go
// pkg/agent/compact_micro.go — 完整实现

// CompactableTools 可压缩工具白名单
var CompactableTools = map[string]bool{
    "list_packages":       true,
    "search_entities":     true,
    "get_entity_detail":   true,
    "get_callers":         true,
    "get_callees":         true,
    "get_call_hotspots":   true,
    "execute_cypher":      true,
    "get_complexity_report": true,
    "get_coupling_report":  true,
    "get_file_declarations": true,
    "list_package_contents": true,
}

// timeDecayConfig 时间衰减配置
type timeDecayConfig struct {
    // 第 1-3 轮前：完整保留
    FullKeepRounds int // 3
    // 第 4-8 轮前：保留 2000 字符
    MediumKeepRounds int // 8
    MediumMaxChars   int // 2000
    // 第 9+ 轮前：保留 500 字符
    OldMaxChars int // 500
}

func (s *MicroCompactStrategy) Compact(ctx context.Context, messages []Message) ([]Message, error) {
    rounds := identifyRounds(messages) // 按 assistant-tool 配对分轮
    totalRounds := len(rounds)
    
    result := make([]Message, 0, len(messages))
    
    for i, msg := range messages {
        roundIdx := findRoundIndex(rounds, i)
        age := totalRounds - roundIdx // 距离当前的轮次数
        
        if msg.Role != RoleTool {
            result = append(result, msg)
            continue
        }
        
        // 对 tool result 消息应用时间衰减
        compacted := make([]ContentBlock, len(msg.Content))
        for j, block := range msg.Content {
            if block.Type != "tool_result" {
                compacted[j] = block
                continue
            }
            
            // 检查是否可压缩
            toolName := findToolNameForResult(messages, block.ToolUseIDRef)
            if !CompactableTools[toolName] || block.IsError {
                compacted[j] = block // 不压缩
                continue
            }
            
            // 时间衰减
            maxChars := s.getMaxCharsForAge(age)
            if len(block.Content) <= maxChars {
                compacted[j] = block
            } else {
                compacted[j] = ContentBlock{
                    Type:         block.Type,
                    ToolUseIDRef: block.ToolUseIDRef,
                    Content:      block.Content[:maxChars] + "\n...[历史数据已压缩]",
                    IsError:      false,
                }
            }
        }
        result = append(result, Message{Role: msg.Role, Content: compacted})
    }
    
    return result, nil
}

func (s *MicroCompactStrategy) getMaxCharsForAge(age int) int {
    cfg := s.decayConfig()
    switch {
    case age <= cfg.FullKeepRounds:
        return math.MaxInt // 不限制
    case age <= cfg.MediumKeepRounds:
        return cfg.MediumMaxChars
    default:
        return cfg.OldMaxChars
    }
}
```

---

## P2-4：Memory 系统

### 4.1 设计方案

#### 4.1.1 核心结构

```go
// pkg/agent/memory.go

// MemoryEntry 一条记忆
type MemoryEntry struct {
    ID          string    `json:"id"`
    Type        string    `json:"type"` // "project_insight", "analysis_pattern", "user_preference"
    Title       string    `json:"title"`
    Content     string    `json:"content"`
    ProjectID   string    `json:"project_id"`
    Tags        []string  `json:"tags,omitempty"`
    CreatedAt   time.Time `json:"created_at"`
    LastUsedAt  time.Time `json:"last_used_at"`
    UseCount    int       `json:"use_count"`
}

// MemoryStore 记忆存储接口
type MemoryStore interface {
    Save(entry MemoryEntry) error
    Search(projectID string, query string, limit int) ([]MemoryEntry, error)
    List(projectID string) ([]MemoryEntry, error)
    Delete(id string) error
    Touch(id string) error // 更新 last_used_at 和 use_count
}

// FileMemoryStore 基于文件的记忆存储
type FileMemoryStore struct {
    basePath string // 例如 .code-scalpel/memory/
}
```

#### 4.1.2 记忆类型

| 类型 | 说明 | 示例 |
|------|------|------|
| `project_insight` | 项目级别的发现 | "该项目有循环依赖问题，主要在 pkg/a ↔ pkg/b 之间" |
| `analysis_pattern` | 分析模式偏好 | "用户倾向于先看整体架构再看细节" |
| `entity_note` | 对特定实体的标注 | "pkg/agent/engine.go 是核心入口，最近经过大重构" |

#### 4.1.3 集成到 System Prompt

```go
func buildMemorySection(ctx *PromptContext) string {
    if ctx.Memories == nil || len(ctx.Memories) == 0 {
        return ""
    }
    var sb strings.Builder
    sb.WriteString("# 历史分析记忆\n\n以下是与当前项目相关的历史分析发现，供参考：\n\n")
    for _, m := range ctx.Memories {
        sb.WriteString(fmt.Sprintf("- **%s**: %s\n", m.Title, m.Content))
    }
    return sb.String()
}
```

#### 4.1.4 自动记忆提取

在 session 完成后，从分析报告中提取值得记住的信息：

```go
// pkg/agent/memory_extract.go

func ExtractMemories(ctx context.Context, llm CompletionProvider, model string, report string, projectID string) ([]MemoryEntry, error) {
    result, err := llm.Complete(ctx, CompletionRequest{
        Model: model,
        SystemPrompt: `从以下分析报告中提取值得记住的关键发现。
每条记忆应该是未来分析时有用的项目级洞察。
返回 JSON 数组：[{"title":"...", "content":"...", "tags":["..."]}]
只提取非显而易见的、有长期价值的发现。`,
        UserPrompt: report,
    })
    // 解析 JSON 并构建 MemoryEntry
}
```

---

## P2-5：Hooks 运行时配置

### 5.1 设计方案

#### 5.1.1 Hook 配置格式

支持在项目配置文件中定义 hooks：

```json
// .code-scalpel/hooks.json
{
  "pre_tool_use": [
    {
      "tool_name": "execute_cypher",
      "action": "log",
      "command": "echo 'Cypher query: {{.Input}}' >> /tmp/cypher.log"
    }
  ],
  "post_tool_use": [
    {
      "tool_name": "*",
      "condition": "result_size > 10000",
      "action": "notify",
      "message": "Large result from {{.ToolName}}: {{.ResultSize}} chars"
    }
  ],
  "post_session": [
    {
      "action": "webhook",
      "url": "https://example.com/analysis-complete",
      "method": "POST"
    }
  ]
}
```

#### 5.1.2 Hook 执行引擎

```go
// pkg/agent/hooks.go

type HookEvent string
const (
    HookPreToolUse   HookEvent = "pre_tool_use"
    HookPostToolUse  HookEvent = "post_tool_use"
    HookPostSession  HookEvent = "post_session"
    HookPreCompact   HookEvent = "pre_compact"
    HookPostCompact  HookEvent = "post_compact"
)

type HookConfig struct {
    ToolName  string `json:"tool_name,omitempty"`  // "*" for all
    Condition string `json:"condition,omitempty"`   // 简单表达式
    Action    string `json:"action"`                // "log", "notify", "webhook", "shell", "deny"
    Command   string `json:"command,omitempty"`
    URL       string `json:"url,omitempty"`
    Message   string `json:"message,omitempty"`
}

type HookManager struct {
    hooks map[HookEvent][]HookConfig
}

type HookContext struct {
    ToolName   string
    Input      map[string]any
    Output     string
    ResultSize int
    Duration   time.Duration
    IsError    bool
}

// RunHooks 执行指定事件的所有 hooks
func (m *HookManager) RunHooks(event HookEvent, ctx HookContext) error {
    for _, hook := range m.hooks[event] {
        if hook.ToolName != "" && hook.ToolName != "*" && hook.ToolName != ctx.ToolName {
            continue
        }
        if err := m.executeHook(hook, ctx); err != nil {
            slog.Warn("hook execution failed", "event", event, "error", err)
        }
    }
    return nil
}
```

#### 5.1.3 集成到 ToolMiddleware

```go
// pkg/agent/middleware_hooks.go

type HookMiddleware struct {
    Manager *HookManager
}

func (m *HookMiddleware) Before(ctx context.Context, toolName string, args map[string]any) error {
    return m.Manager.RunHooks(HookPreToolUse, HookContext{
        ToolName: toolName,
        Input:    args,
    })
}

func (m *HookMiddleware) After(ctx context.Context, toolName string, args map[string]any, result any, err error) (any, error) {
    output := fmt.Sprintf("%v", result)
    m.Manager.RunHooks(HookPostToolUse, HookContext{
        ToolName:   toolName,
        Input:      args,
        Output:     output,
        ResultSize: len(output),
        IsError:    err != nil,
    })
    return result, err
}
```

---

## P2-6：Native Mode Tool Deferred Loading

### 6.1 设计方案

#### 6.1.1 Tool 接口扩展

```go
// pkg/agent/tool.go — 新增可选接口

type DeferrableTool interface {
    Tool
    // ShouldDefer 返回 true 表示该工具应延迟加载
    ShouldDefer() bool
    // SearchHint 返回搜索提示词（帮助 ToolSearch 匹配）
    SearchHint() string
}
```

#### 6.1.2 ToolRegistry 分区

```go
// pkg/agent/registry.go — 新增方法

// ToToolDefinitionsWithDefer 返回核心工具定义 + search_tools
// 延迟工具只在 ToolSearch 被调用后才加入
func (r *ToolRegistry) ToToolDefinitionsWithDefer() (core []ToolDefinition, deferred []string) {
    for _, name := range r.order {
        tool := r.tools[name]
        if dt, ok := tool.(DeferrableTool); ok && dt.ShouldDefer() {
            deferred = append(deferred, name)
            continue
        }
        core = append(core, ToolToDefinition(tool))
    }
    
    if len(deferred) > 0 {
        // 添加 tool_search 元工具
        core = append(core, ToolDefinition{
            Name:        "tool_search",
            Description: "搜索更多可用工具。当前已加载 " + strconv.Itoa(len(core)) + " 个核心工具，另有 " + strconv.Itoa(len(deferred)) + " 个工具可通过搜索发现。",
            InputSchema: map[string]any{
                "type": "object",
                "properties": map[string]any{
                    "query": map[string]any{"type": "string", "description": "搜索关键词"},
                },
                "required": []string{"query"},
            },
        })
    }
    
    return core, deferred
}
```

#### 6.1.3 动态工具注入

在 native loop 中，当 LLM 调用 `tool_search` 时，将匹配的延迟工具加入 tools 列表：

```go
if tu.ToolName == "tool_search" {
    // 搜索匹配的延迟工具
    matched := l.searchDeferredTools(query, deferredNames)
    // 将匹配的工具定义加入 tools 列表
    for _, name := range matched {
        if tool, ok := l.registry.Get(name); ok {
            tools = append(tools, ToolToDefinition(tool))
        }
    }
}
```

---

## P2-7：丰富消息类型

### 7.1 设计方案

```go
// pkg/agent/messages.go — 扩展消息体系

// MessageType 消息类型判别
type MessageType string
const (
    MessageTypeText        MessageType = "text"
    MessageTypeToolUse     MessageType = "tool_use"
    MessageTypeToolResult  MessageType = "tool_result"
    MessageTypeThinking    MessageType = "thinking"
    MessageTypeProgress    MessageType = "progress"     // 工具执行进度
    MessageTypeAttachment  MessageType = "attachment"    // 附件（memory, CLAUDE.md 等）
    MessageTypeCompactMark MessageType = "compact_mark"  // compact 边界标记
)

// ContentBlock 扩展
type ContentBlock struct {
    Type string `json:"type"`
    
    // text
    Text string `json:"text,omitempty"`
    
    // tool_use
    ToolUseID string          `json:"id,omitempty"`
    ToolName  string          `json:"name,omitempty"`
    Input     json.RawMessage `json:"input,omitempty"`
    
    // tool_result
    ToolUseIDRef string `json:"tool_use_id,omitempty"`
    Content      string `json:"content,omitempty"`
    IsError      bool   `json:"is_error,omitempty"`
    
    // thinking
    ThinkingText     string `json:"thinking,omitempty"`
    RedactedThinking bool   `json:"redacted_thinking,omitempty"`
    
    // progress
    ProgressType string `json:"progress_type,omitempty"` // "tool_start", "tool_progress", "tool_complete"
    ProgressData any    `json:"progress_data,omitempty"`
    
    // attachment
    AttachmentType string `json:"attachment_type,omitempty"` // "memory", "context", "hook_result"
    AttachmentData any    `json:"attachment_data,omitempty"`
    
    // compact_mark
    CompactID      string `json:"compact_id,omitempty"`
    CompactSummary string `json:"compact_summary,omitempty"`
    
    // 通用元数据
    MessageUUID string    `json:"uuid,omitempty"` // 消息唯一标识
    Timestamp   time.Time `json:"timestamp,omitempty"`
}
```

#### 7.1.2 normalizeMessagesForAPI

发送给 API 前，过滤掉非 API 消息类型：

```go
func NormalizeMessagesForAPI(messages []Message) []Message {
    var normalized []Message
    for _, msg := range messages {
        var apiBlocks []ContentBlock
        for _, block := range msg.Content {
            switch block.Type {
            case "text", "tool_use", "tool_result", "thinking", "redacted_thinking":
                apiBlocks = append(apiBlocks, block)
            // progress, attachment, compact_mark 等不发送给 API
            }
        }
        if len(apiBlocks) > 0 {
            normalized = append(normalized, Message{Role: msg.Role, Content: apiBlocks})
        }
    }
    return normalized
}
```

---

## P2-8：Abort 层级控制

### 8.1 设计方案

```go
// pkg/agent/abort.go

// AbortController 层级化的取消控制器
type AbortController struct {
    ctx    context.Context
    cancel context.CancelFunc
    parent *AbortController
}

// NewAbortController 创建根控制器
func NewAbortController(parent context.Context) *AbortController {
    ctx, cancel := context.WithCancel(parent)
    return &AbortController{ctx: ctx, cancel: cancel}
}

// Child 创建子控制器（子取消不影响父）
func (a *AbortController) Child() *AbortController {
    ctx, cancel := context.WithCancel(a.ctx)
    return &AbortController{ctx: ctx, cancel: cancel, parent: a}
}

// Sibling 创建兄弟控制器（共享同一个取消源）
// 用于同批次工具执行 — 一个失败，其余立即取消
func (a *AbortController) Sibling() (*AbortController, context.CancelFunc) {
    siblingCtx, siblingCancel := context.WithCancel(a.ctx)
    return &AbortController{ctx: siblingCtx, cancel: siblingCancel, parent: a}, siblingCancel
}

func (a *AbortController) Context() context.Context { return a.ctx }
func (a *AbortController) Cancel()                   { a.cancel() }
func (a *AbortController) Done() <-chan struct{}      { return a.ctx.Done() }
```

集成到并发工具执行中：

```go
func (l *AgentLoop) executeToolsConcurrently(parentCtx context.Context, ...) []ContentBlock {
    parentAbort := NewAbortController(parentCtx)
    siblingAbort, cancelSiblings := parentAbort.Sibling()
    defer cancelSiblings()
    
    for i, tu := range toolUses {
        go func() {
            toolCtx := siblingAbort.Context()
            // 如果某个工具失败且是 Bash 类工具，取消兄弟
            result, err := l.dispatcher.Dispatch(toolCtx, tu.ToolName, args)
            if err != nil && isCriticalToolError(err) {
                cancelSiblings() // 取消同批次其他工具
            }
        }()
    }
}
```

---

## 变更清单总览

| 文件 | 操作 | 说明 |
|------|------|------|
| `pkg/agent/types.go` | 修改 | SystemPromptBlock, ThinkingConfig |
| `pkg/agent/thinking.go` | 新建 | ThinkingConfig + thinking rules |
| `pkg/agent/compact_micro.go` | 修改 | 时间衰减完整实现 |
| `pkg/agent/memory.go` | 新建 | MemoryEntry + MemoryStore |
| `pkg/agent/memory_extract.go` | 新建 | 自动记忆提取 |
| `pkg/agent/hooks.go` | 新建 | HookManager + 运行时配置 |
| `pkg/agent/middleware_hooks.go` | 新建 | HookMiddleware |
| `pkg/agent/messages.go` | 修改 | 扩展 ContentBlock 类型 |
| `pkg/agent/abort.go` | 新建 | AbortController 层级化 |
| `pkg/agent/registry.go` | 修改 | Deferred loading 支持 |
| `pkg/agent/tool.go` | 修改 | DeferrableTool 接口 |

---

## 兼容性影响

| 维度 | 影响 |
|------|------|
| API 接口 | 新增 SSE 事件（thinking, progress, memory_match），前端需适配 |
| LLM Provider | ChatCompletionRequest 新增可选字段，不破坏现有 provider |
| 工具接口 | DeferrableTool 是可选接口，不影响现有工具 |
| 存储 | Memory 系统新增文件存储目录 `.code-scalpel/memory/` |
| 配置 | 新增 `.code-scalpel/hooks.json` 可选配置文件 |
