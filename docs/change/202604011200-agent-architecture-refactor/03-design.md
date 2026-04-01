# 方案设计

## 文档信息

- Task ID: 202604011200-agent-architecture-refactor
- 日期: 2026-04-01

---

## 候选方案对比

### 方案 A：渐进式重构（推荐）

在现有代码基础上分阶段重构，每个阶段独立可交付、可回滚。

- **优点**：风险低，可分步验证，不影响在线服务
- **缺点**：中间状态可能存在新旧代码并存
- **工期**：7 个阶段，每阶段独立闭环

### 方案 B：全量重写

从零开始重新设计 `pkg/agent/` 包。

- **优点**：架构最优，无历史包袱
- **缺点**：风险极高，长时间无法交付，回归测试成本大
- **工期**：不可预估

### 方案 C：Adapter 模式包装

在现有架构外层包装 Claude Code 风格的接口，内部保持不变。

- **优点**：改动最小
- **缺点**：治标不治本，维护两层代码

**最终选择：方案 A — 渐进式重构**

理由：风险可控、每阶段都有可验证的交付物、不影响在线服务。

---

## 重构路线图：7 个阶段

### 阶段 1：工具注册制（Tool Registry）

**目标**：将工具从硬编码 switch 语句重构为接口驱动的注册制。

**Claude Code 参考**：`Tool.ts` + `tools.ts` + `buildTool()` 工厂模式

#### 1.1 新增 Tool 接口

```go
// pkg/agent/tool.go

// Tool 是所有分析工具必须实现的接口。
// 灵感来自 Claude Code 的 Tool 接口，每个工具自描述、自包含。
type Tool interface {
    // === 元数据 ===
    Name() string                    // 工具唯一标识符
    Description() string             // 给 LLM 看的工具描述
    Parameters() []ToolParam         // 参数定义（用于生成 JSON Schema）
    
    // === 能力声明 ===
    IsReadOnly() bool                // 是否无副作用（用于权限决策）
    IsConcurrencySafe() bool         // 是否可并行执行
    Category() ToolCategory          // 工具分类（graph/file/meta/generation）
    
    // === 执行 ===
    Validate(args map[string]any) error                           // 参数校验
    Execute(ctx context.Context, args map[string]any) (any, error) // 执行
}

// ToolParam 描述工具的单个参数。
type ToolParam struct {
    Name        string   `json:"name"`
    Type        string   `json:"type"`        // "string", "integer", "array", "boolean"
    Required    bool     `json:"required"`
    Description string   `json:"description"`
    Enum        []string `json:"enum,omitempty"`
}

// ToolCategory 工具分类。
type ToolCategory string

const (
    ToolCategoryGraph      ToolCategory = "graph"      // 知识图谱查询
    ToolCategoryFile       ToolCategory = "file"       // 文件操作
    ToolCategoryMeta       ToolCategory = "meta"       // 元工具（search_tools 等）
    ToolCategoryGeneration ToolCategory = "generation"  // 生成类工具
)
```

#### 1.2 工具注册表

```go
// pkg/agent/registry.go

// ToolRegistry 管理所有可用工具的注册和查找。
type ToolRegistry struct {
    mu    sync.RWMutex
    tools map[string]Tool
    order []string // 保持注册顺序
}

func NewToolRegistry() *ToolRegistry { ... }

func (r *ToolRegistry) Register(tool Tool) error { ... }
func (r *ToolRegistry) Get(name string) (Tool, bool) { ... }
func (r *ToolRegistry) List() []Tool { ... }
func (r *ToolRegistry) ListByCategory(cat ToolCategory) []Tool { ... }
func (r *ToolRegistry) ToJSONSchema() []map[string]any { ... }  // 生成 LLM tool_use 格式
func (r *ToolRegistry) ToToolInfos() []ToolInfo { ... }          // 兼容旧格式
```

#### 1.3 将现有 24 个工具迁移为独立实现

每个工具独立文件，例如：

```go
// pkg/agent/tools/list_packages.go

type ListPackagesTool struct {
    client *neo4jclient.Client
}

func (t *ListPackagesTool) Name() string        { return "list_packages" }
func (t *ListPackagesTool) Description() string  { return "获取项目中所有包的列表..." }
func (t *ListPackagesTool) IsReadOnly() bool     { return true }
func (t *ListPackagesTool) IsConcurrencySafe() bool { return true }
func (t *ListPackagesTool) Category() ToolCategory  { return ToolCategoryGraph }

func (t *ListPackagesTool) Parameters() []ToolParam {
    return []ToolParam{
        {Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
        {Name: "filter", Type: "string", Required: false, Description: "包名关键词过滤"},
    }
}

func (t *ListPackagesTool) Validate(args map[string]any) error {
    if _, ok := args["project_id"].(string); !ok {
        return fmt.Errorf("project_id is required")
    }
    return nil
}

func (t *ListPackagesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
    projectID := args["project_id"].(string)
    filter, _ := args["filter"].(string)
    return t.client.ListPackages(ctx, projectID, filter)
}
```

#### 1.4 保持向后兼容

`Neo4jToolExecutor` 保留但内部改用 `ToolRegistry` 分发：

```go
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
    tool, ok := e.registry.Get(toolName)
    if !ok {
        return "", fmt.Errorf("unknown tool: %s", toolName)
    }
    var args map[string]any
    json.Unmarshal([]byte(argsJSON), &args)
    if err := tool.Validate(args); err != nil {
        return "", err
    }
    result, err := tool.Execute(ctx, args)
    // marshal result to JSON string
}
```

**为什么这样做**：
- 新增工具只需要 `实现 Tool 接口 + registry.Register()`，不需要修改任何已有代码
- 工具自描述，可以给前端展示分类、权限、参数 schema
- 工具可独立单元测试
- Claude Code 的核心设计哲学：**工具系统和 Agent 循环完全解耦**

---

### 阶段 2：增强 CompletionProvider，支持原生 Tool Use

**目标**：扩展 LLM 接口，支持多轮对话（messages）和原生 tool_use。

**Claude Code 参考**：`services/api/claude.ts` — streaming API with tools

#### 2.1 新消息模型

```go
// pkg/agent/messages.go

// Role 消息角色。
type Role string

const (
    RoleSystem    Role = "system"
    RoleUser      Role = "user"
    RoleAssistant Role = "assistant"
    RoleTool      Role = "tool"  // tool_result
)

// Message 是 LLM 对话中的一条消息。
type Message struct {
    Role    Role          `json:"role"`
    Content []ContentBlock `json:"content"` // 可以是 text, tool_use, tool_result
}

// ContentBlock 是消息内容的一个块。
type ContentBlock struct {
    Type      string          `json:"type"`                  // "text", "tool_use", "tool_result"
    Text      string          `json:"text,omitempty"`
    ToolUseID string          `json:"id,omitempty"`          // tool_use block 的 ID
    ToolName  string          `json:"name,omitempty"`        // tool_use: 工具名
    Input     json.RawMessage `json:"input,omitempty"`       // tool_use: 参数
    Content   string          `json:"content,omitempty"`     // tool_result: 结果
    IsError   bool            `json:"is_error,omitempty"`    // tool_result: 是否失败
}

// StopReason LLM 停止原因。
type StopReason string

const (
    StopReasonEndTurn   StopReason = "end_turn"
    StopReasonToolUse   StopReason = "tool_use"
    StopReasonMaxTokens StopReason = "max_tokens"
)
```

#### 2.2 扩展 CompletionProvider

```go
// pkg/agent/types.go

// ChatCompletionProvider 支持多轮对话和原生 tool_use 的 LLM 接口。
// 这是 CompletionProvider 的增强版本。
type ChatCompletionProvider interface {
    CompletionProvider // 保持向后兼容

    // ChatComplete 发送多轮对话请求，支持 tool_use。
    ChatComplete(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error)

    // SupportsToolUse 返回该 provider 是否支持原生 tool_use。
    SupportsToolUse() bool
}

type ChatCompletionRequest struct {
    Model        string
    SystemPrompt string
    Messages     []Message
    Tools        []ToolDefinition  // LLM tool_use 格式的工具定义
    MaxTokens    int
    Temperature  float64
}

type ToolDefinition struct {
    Name        string         `json:"name"`
    Description string         `json:"description"`
    InputSchema map[string]any `json:"input_schema"` // JSON Schema
}

type ChatCompletionResult struct {
    Provider         string
    Model            string
    Content          []ContentBlock  // 可能包含 text + tool_use 混合
    StopReason       StopReason
    PromptTokens     int
    CompletionTokens int
}
```

#### 2.3 两种 Agent 循环模式

```go
// 模式 1：原生 Tool Use 模式（Claude、GPT 等支持 function calling 的 LLM）
// 
//   User prompt → messages[] → LLM API (with tools) → response
//                                  ↓
//                        stop_reason == "tool_use"?
//                           ↙        ↘
//                         yes         no
//                          ↓           ↓
//                   execute tools   return text
//                   append result   
//                     loop ←────────┘
//
// 模式 2：Planner 模式（兼容不支持 tool_use 的 LLM，如 DeepSeek）
// 
//   保持现有 ReAct 循环不变
```

**为什么这样做**：
- Claude Code 的核心洞察：**LLM 本身就是最好的 Planner**
- 当 LLM 支持原生 tool_use 时，额外的 Planner 调用纯粹是浪费
- 原生 tool_use 经过专门训练，工具选择准确率更高
- 保留 Planner 模式作为 fallback，兼容不支持 tool_use 的 provider

---

### 阶段 3：Engine 拆分与 Agent Loop 重构

**目标**：将 Engine 拆分为职责清晰的子模块，引入统一的 Agent Loop。

**Claude Code 参考**：`query.ts`（纯循环）+ `QueryEngine.ts`（生命周期管理）

#### 3.1 职责拆分

```
当前 Engine（850+ 行）
     ↓ 拆分为
┌─────────────────────────────────────┐
│  AgentLoop (pkg/agent/loop.go)      │ ← 核心循环逻辑
│  ├─ RunNativeToolUse()              │    （约 200 行）
│  └─ RunPlannerBased()               │
├─────────────────────────────────────┤
│  SessionManager (session_mgr.go)    │ ← Session 生命周期
│  ├─ Create/Get/List/Cancel          │    （约 150 行）
│  └─ CardDeck CRUD                   │
├─────────────────────────────────────┤
│  ToolDispatcher (dispatcher.go)     │ ← 工具分发 + 中间件
│  ├─ Dispatch(toolName, args)        │    （约 150 行）
│  ├─ DispatchParallel(calls)         │
│  └─ middleware chain                │
├─────────────────────────────────────┤
│  Engine (engine.go)                 │ ← 精简为组装器
│  ├─ NewEngine()                     │    （约 100 行）
│  ├─ RunAsk() / RunAnalyze()         │
│  └─ RunCard()                       │
└─────────────────────────────────────┘
```

#### 3.2 统一的 Agent Loop

```go
// pkg/agent/loop.go

// AgentLoop 是 Agent 的核心执行循环。
type AgentLoop struct {
    llm        ChatCompletionProvider
    registry   *ToolRegistry
    dispatcher *ToolDispatcher
    contextMgr *ContextManager
    events     *broadcaster
    store      *SessionStore
    cfg        config.AgentConfig
}

// Run 执行 Agent 循环。根据 LLM 是否支持 tool_use 自动选择模式。
func (l *AgentLoop) Run(ctx context.Context, session *Session) error {
    if l.llm.SupportsToolUse() {
        return l.runNativeToolUse(ctx, session)
    }
    return l.runPlannerBased(ctx, session)
}

// runNativeToolUse 使用 LLM 原生 tool_use 的循环。
func (l *AgentLoop) runNativeToolUse(ctx context.Context, session *Session) error {
    messages := session.InitialMessages()
    tools := l.registry.ToToolDefinitions()

    for round := 0; round < l.cfg.MaxSteps; round++ {
        // 1. 调用 LLM
        result, err := l.llm.ChatComplete(ctx, ChatCompletionRequest{
            SystemPrompt: session.SystemPrompt,
            Messages:     messages,
            Tools:        tools,
        })
        if err != nil { return err }

        // 2. 处理响应
        assistantMsg := Message{Role: RoleAssistant, Content: result.Content}
        messages = append(messages, assistantMsg)

        // 3. 检查停止原因
        switch result.StopReason {
        case StopReasonEndTurn:
            // LLM 决定结束，提取文本作为最终结果
            return session.Complete(extractText(result.Content))
            
        case StopReasonToolUse:
            // 执行所有 tool_use blocks
            toolResults := l.dispatcher.ExecuteAll(ctx, extractToolUses(result.Content))
            toolResultMsg := Message{Role: RoleTool, Content: toolResults}
            messages = append(messages, toolResultMsg)
            
        case StopReasonMaxTokens:
            // 触发上下文压缩
            messages = l.contextMgr.Compact(ctx, messages)
        }

        // 4. Token 预算检查
        if l.contextMgr.IsBudgetCritical(result.PromptTokens) {
            messages = l.contextMgr.Compact(ctx, messages)
        }
    }
    
    return session.Complete("max steps reached")
}
```

**为什么这样做**：
- Claude Code 的 `query.ts` 证明了核心循环可以非常简洁
- 关键洞察：**循环不关心工具数量，只关心 stop_reason**
- 拆分后每个文件职责单一，容易理解和测试
- ToolDispatcher 提供中间件扩展点

---

### 阶段 4：工具执行中间件（Hook 系统）

**目标**：在工具执行前后提供可扩展的 Hook 点。

**Claude Code 参考**：`utils/hooks/` — Pre/Post tool execution hooks

#### 4.1 中间件接口

```go
// pkg/agent/middleware.go

// ToolMiddleware 是工具执行的中间件。
type ToolMiddleware interface {
    // Before 在工具执行前调用。返回 error 则阻止执行。
    Before(ctx context.Context, toolName string, args map[string]any) error
    // After 在工具执行后调用。可修改结果。
    After(ctx context.Context, toolName string, args map[string]any, result any, err error) (any, error)
}

// ToolDispatcher 管理工具分发和中间件链。
type ToolDispatcher struct {
    registry    *ToolRegistry
    middlewares []ToolMiddleware
}

func (d *ToolDispatcher) Use(mw ToolMiddleware) { ... }

func (d *ToolDispatcher) Dispatch(ctx context.Context, toolName string, args map[string]any) (any, error) {
    tool, ok := d.registry.Get(toolName)
    if !ok { return nil, fmt.Errorf("unknown tool: %s", toolName) }

    // Before hooks
    for _, mw := range d.middlewares {
        if err := mw.Before(ctx, toolName, args); err != nil {
            return nil, err
        }
    }

    // Execute
    result, err := tool.Execute(ctx, args)

    // After hooks
    for _, mw := range d.middlewares {
        result, err = mw.After(ctx, toolName, args, result, err)
    }
    return result, err
}
```

#### 4.2 内置中间件

```go
// 日志中间件
type LoggingMiddleware struct{}

// Metrics 中间件（替代 engine.go 中散落的 prometheus 调用）
type MetricsMiddleware struct{}

// 超时中间件（替代 engine.go 中的 stepCtx timeout）
type TimeoutMiddleware struct{ Timeout time.Duration }

// 重试中间件（替代 engine.go 中的 isTransientError 逻辑）
type RetryMiddleware struct{ MaxRetries int }

// 事件广播中间件（替代 engine.go 中的 events.emit 调用）
type BroadcastMiddleware struct{ Events *broadcaster }

// 持久化中间件（替代 engine.go 中的 store.RecordStep 调用）
type PersistMiddleware struct{ Store *SessionStore }
```

**为什么这样做**：
- 当前 `executeToolStep()` 方法包含了超时、重试、metrics、事件广播、持久化等横切关注点
- 中间件模式将这些关注点解耦，每个可独立启用/禁用
- Claude Code 的 Hook 系统允许用户通过 settings.json 自定义工具执行行为
- 我们的中间件可以在前端配置（满足"前端可配置可展示"原则）

---

### 阶段 5：子 Agent 系统

**目标**：引入子 Agent 机制，支持任务分解和并行执行。

**Claude Code 参考**：`AgentTool` + `forkSubagent.ts` + `InProcessTeammateTask`

#### 5.1 Agent 接口

```go
// pkg/agent/agent.go

// Agent 是一个可执行分析任务的实体。
type Agent struct {
    ID        uuid.UUID
    ParentID  *uuid.UUID       // 父 Agent（nil = 顶级）
    SessionID uuid.UUID
    Loop      *AgentLoop
    Registry  *ToolRegistry    // 可以是父级 registry 的子集
    Messages  []Message        // 独立的对话历史
    Status    AgentStatus
}

// AgentStatus Agent 状态。
type AgentStatus string

const (
    AgentStatusIdle    AgentStatus = "idle"
    AgentStatusRunning AgentStatus = "running"
    AgentStatusDone    AgentStatus = "done"
    AgentStatusFailed  AgentStatus = "failed"
)
```

#### 5.2 SpawnAgent 工具

作为一个标准 Tool 注册：

```go
// pkg/agent/tools/spawn_agent.go

type SpawnAgentTool struct {
    engine *Engine
}

func (t *SpawnAgentTool) Name() string { return "spawn_agent" }
func (t *SpawnAgentTool) Description() string {
    return "启动一个子 Agent 来处理复杂的子任务。子 Agent 拥有独立的对话历史和工具集。"
}

func (t *SpawnAgentTool) Execute(ctx context.Context, args map[string]any) (any, error) {
    prompt := args["prompt"].(string)
    toolFilter, _ := args["allowed_tools"].([]string)
    
    childAgent := t.engine.SpawnChild(ctx, SpawnOptions{
        Prompt:       prompt,
        AllowedTools: toolFilter,
        MaxSteps:     10, // 子 Agent 步数限制
    })
    
    // 同步等待子 Agent 完成（类似 Claude Code 的 in-process 模式）
    result, err := childAgent.RunSync(ctx)
    return result, err
}
```

#### 5.3 Agent 间通信

```go
// SendMessage 工具 — 向指定 Agent 发送消息并等待回复
type SendMessageTool struct{ ... }

// TaskBoard — 共享任务板
type TaskBoard struct {
    mu    sync.RWMutex
    tasks map[uuid.UUID]*Task
}

type Task struct {
    ID          uuid.UUID
    Description string
    AssignedTo  *uuid.UUID
    Status      TaskStatus
    Result      string
}
```

**为什么这样做**：
- 当前的 `Orchestrator` 是 Agent 的硬编码变体，不够灵活
- Claude Code 证明子 Agent 可以作为**工具**暴露给 LLM，由 LLM 自己决定是否需要分解任务
- 子 Agent 的隔离性（独立消息历史）避免了上下文污染
- 前端可以展示 Agent 层级关系和各自的执行进度

---

### 阶段 6：多策略上下文压缩

**目标**：提供多种上下文压缩策略，替代当前的简单截断。

**Claude Code 参考**：`services/compact/` — autoCompact, snipCompact, contextCollapse

#### 6.1 压缩策略接口

```go
// pkg/agent/compact.go

// CompactStrategy 上下文压缩策略。
type CompactStrategy interface {
    Name() string
    // Compact 压缩消息历史，返回压缩后的消息列表。
    Compact(ctx context.Context, messages []Message) ([]Message, error)
}

// TruncateStrategy — 当前策略，保留最近 N 步完整，旧步截断
type TruncateStrategy struct{ KeepRecent int }

// SummarizeStrategy — LLM 摘要压缩（Claude Code 的 autoCompact）
type SummarizeStrategy struct{ LLM ChatCompletionProvider }

// SnipStrategy — 移除失败步骤和空结果（Claude Code 的 snipCompact）
type SnipStrategy struct{}
```

#### 6.2 增强 ContextManager

```go
type ContextManager struct {
    budget     int
    strategies []CompactStrategy  // 按优先级排序
}

func (m *ContextManager) Compact(ctx context.Context, messages []Message) []Message {
    for _, strategy := range m.strategies {
        if m.estimateTokens(messages) <= m.budget {
            break
        }
        messages, _ = strategy.Compact(ctx, messages)
    }
    return messages
}
```

**为什么这样做**：
- 简单截断丢失信息太多，LLM 可能重复调用已执行过的工具
- LLM 摘要压缩保留关键信息同时大幅减少 token
- 多策略组合比单一策略更灵活

---

### 阶段 7：前端 API 增强 + 事件流升级

**目标**：所有新增能力都通过 API 暴露给前端。

#### 7.1 新增 API 端点

```
GET  /api/agent/tools                    → 返回所有工具的元数据（含分类、参数 schema）
GET  /api/agent/tools/:name              → 返回单个工具详情
GET  /api/agent/sessions/:id/agents      → 返回 Session 的 Agent 层级树
GET  /api/agent/sessions/:id/messages    → 返回原始消息历史
POST /api/agent/sessions/:id/compact     → 手动触发上下文压缩
```

#### 7.2 增强 SSE 事件

```json
// 新增事件类型
{"type": "tool_use",     "data": {"tool_name": "...", "args": {...}, "tool_use_id": "..."}}
{"type": "tool_result",  "data": {"tool_use_id": "...", "result": "...", "is_error": false}}
{"type": "agent_spawn",  "data": {"child_id": "...", "prompt": "...", "parent_id": "..."}}
{"type": "agent_done",   "data": {"agent_id": "...", "result": "..."}}
{"type": "text_delta",   "data": {"text": "..."}}  // 流式文本输出
{"type": "context_compact", "data": {"strategy": "summarize", "before_tokens": 50000, "after_tokens": 15000}}
```

#### 7.3 前端 TypeScript 类型

```typescript
// 工具元数据（新增）
interface ToolMeta {
  name: string
  description: string
  category: 'graph' | 'file' | 'meta' | 'generation'
  parameters: ToolParam[]
  isReadOnly: boolean
  isConcurrencySafe: boolean
}

// Agent 层级（新增）
interface AgentNode {
  id: string
  parentId: string | null
  sessionId: string
  status: 'idle' | 'running' | 'done' | 'failed'
  prompt: string
  children: AgentNode[]
}
```

---

## 变更点清单

| 阶段 | 新增文件 | 修改文件 | 删除文件 |
|------|---------|---------|---------|
| 1 | `tool.go`, `registry.go`, `tools/*.go` (24个) | `executor.go`, `engine.go` | 无 |
| 2 | `messages.go`, `chat_provider.go` | `types.go`, `router.go` | 无 |
| 3 | `loop.go`, `session_mgr.go`, `dispatcher.go` | `engine.go`（大幅瘦身） | 无 |
| 4 | `middleware.go`, `middlewares/*.go` | `dispatcher.go` | 无 |
| 5 | `agent.go`, `tools/spawn_agent.go`, `taskboard.go` | `engine.go`, `models/` | `orchestrator.go`（可选） |
| 6 | `compact.go`, `compact_strategies.go` | `context_manager.go` | 无 |
| 7 | 前端组件 | `handler.go`, `router.go` | 无 |

## 接口 / 数据结构变更

| 变更 | 类型 | 详情 |
|------|------|------|
| `Tool` interface | 新增 | 工具标准接口 |
| `ToolRegistry` | 新增 | 工具注册表 |
| `ChatCompletionProvider` | 新增 | 扩展的 LLM 接口 |
| `Message`, `ContentBlock` | 新增 | 消息模型 |
| `ToolMiddleware` | 新增 | 中间件接口 |
| `AgentLoop` | 新增 | 核心循环 |
| `CompactStrategy` | 新增 | 压缩策略接口 |
| `CompletionProvider` | 保留 | 向后兼容 |
| `ToolExecutor` | 保留 | 向后兼容（内部改用 Registry） |

## 兼容性影响

1. **API 兼容**：现有 `/api/agent/ask`、`/api/agent/analyze` 端点保持不变
2. **SSE 兼容**：现有事件类型保留，新增事件类型为增量添加
3. **数据库兼容**：不修改现有表结构，仅可能新增字段（nullable）
4. **LLM 兼容**：保留 Planner 模式作为 fallback

## 回滚方案

每个阶段独立可回滚：
- 阶段 1：`Neo4jToolExecutor` 保留旧的 switch 实现作为 fallback
- 阶段 2：`CompletionProvider` 旧接口保留
- 阶段 3：Engine 旧方法不立即删除，标记 deprecated
- 阶段 4-7：纯增量，不删除现有功能

## 验证方案

每个阶段的验证标准：

1. **阶段 1**：`go test ./pkg/agent/tools/...` — 每个工具独立测试通过
2. **阶段 2**：使用 Claude API 的 tool_use 成功完成一次分析
3. **阶段 3**：现有 API 集成测试全部通过
4. **阶段 4**：中间件链正确执行（日志、metrics、事件广播）
5. **阶段 5**：子 Agent 能被 LLM 自动调用并返回结果
6. **阶段 6**：长会话自动触发压缩，压缩后 LLM 不重复调用工具
7. **阶段 7**：前端能展示工具元数据和 Agent 层级

## 为什么要这样重构 — 总结

### 核心理由

| 维度 | 当前架构 | 重构后 | Claude Code 证明了什么 |
|------|---------|--------|----------------------|
| **工具扩展** | 改 2 处代码 + 850 行 engine | 实现接口 + 注册 1 行 | 40+ 工具零耦合共存 |
| **LLM 调用** | 每步 2 次（Planner + Execute） | 每步 1 次（原生 tool_use） | 成本减半，准确率更高 |
| **Agent 循环** | 850 行单体 Engine | 200 行纯循环 | query.ts 证明循环可以极简 |
| **可扩展性** | 无 Hook，硬编码横切关注点 | 中间件链，可配置 | 12 层渐进式机制 |
| **多 Agent** | 仅 Orchestrator（硬编码分解） | 子 Agent 作为工具（LLM 决策） | 支持 fork/in-process/remote |
| **上下文管理** | 单一截断策略 | 多策略组合 | 3 种压缩策略可选 |

### 关键洞察

1. **LLM 本身就是最好的 Planner** — 不需要额外的 Planner LLM 调用来决定下一步行动，LLM 的原生 tool_use 已经包含了规划能力
2. **循环不关心工具数量** — Agent 循环应该只关心 `stop_reason`，工具的增减不应该影响循环代码
3. **子 Agent 是一种工具** — 任务分解不需要硬编码的 Orchestrator，把 spawn_agent 作为普通工具注册，LLM 自己决定是否需要分解
4. **横切关注点用中间件** — 超时、重试、metrics、日志、事件广播应该是可插拔的中间件，不是硬编码在执行方法中
