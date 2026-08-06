# Agent 架构重构：现状分析与方案设计

> **Task ID**: 202604011200-agent-architecture-refactor  
> **日期**: 2026-04-01  
> **参考对象**: Claude Code (Anthropic CLI) Agent 架构

---

## 第一部分：现状分析

### 1.1 当前架构总览

```
┌─────────────────────────────────────────────────────────┐
│  HTTP API Layer (pkg/api/agent/handler.go)              │
├─────────────────────────────────────────────────────────┤
│  Engine (orchestrates entire flow)        engine.go     │
│  ├─ Planner       (LLM decision-making)  planner.go    │
│  ├─ Executor      (tool invocation)      executor.go   │
│  ├─ Synthesizer   (report generation)    synthesizer.go │
│  ├─ Evaluator     (quality check)        evaluator.go  │
│  └─ Relay         (session handoff)      session_relay.go│
├─────────────────────────────────────────────────────────┤
│  Supporting Components                                  │
│  ├─ SessionStore   (DB persistence)      session.go    │
│  ├─ ContextManager (token budget)        context_manager.go│
│  ├─ Broadcaster    (SSE events)          broadcaster.go │
│  └─ Strategy       (builtin & custom)    strategy.go   │
├─────────────────────────────────────────────────────────┤
│  Tool Layer (via ToolExecutor interface)                 │
│  ├─ Neo4jToolExecutor  (24 tools, switch dispatch)      │
│  └─ FilteredToolExecutor (tool restrictions)            │
├─────────────────────────────────────────────────────────┤
│  LLM Layer (via CompletionProvider interface)            │
│  ├─ Claude   (via agentLLMAdapter)                      │
│  └─ DeepSeek (via agentLLMAdapter)                      │
└─────────────────────────────────────────────────────────┘
```

### 1.2 核心文件清单

| 文件 | 行数(估) | 职责 |
|------|---------|------|
| `engine.go` | ~850 | 主循环、四种执行模式、Session/CardDeck CRUD |
| `planner.go` | ~200 | 自定义 Planner，构造 prompt 让 LLM 输出 JSON 决策 |
| `executor.go` | ~335 | 工具元数据定义 + switch 语句分发执行 |
| `synthesizer.go` | ~90 | 最终报告合成 |
| `evaluator.go` | ~90 | 报告质量评估 |
| `session.go` | ~200 | 数据库持久化（GORM） |
| `session_relay.go` | ~150 | 跨 Session 接力（长任务续航） |
| `broadcaster.go` | ~80 | SSE 事件发布/订阅 |
| `context_manager.go` | ~120 | Token 预算管理 + 历史截断压缩 |
| `strategy.go` | ~100 | 预定义分析策略 |
| `types.go` | ~150 | 核心接口和类型定义 |
| `composite_executor.go` | ~50 | 工具组合执行 |
| `orchestrator.go` | ~270 | 多 Agent 任务分解（硬编码分解逻辑） |

### 1.3 当前执行流程

**Free-Form 模式（ReAct 循环）**：

```
HTTP POST /api/agent/ask
  → handler.HandleAsk()
    → engine.RunAsk()
      → store.CreateSession()
      → go engine.executeFreeForm()          // 异步启动
        → for round := 0; round < maxSteps:
          │
          │  planner.PlanNext()               // ← LLM 调用 #1: 规划
          │    构造 system prompt（含工具列表文本 + 历史文本）
          │    发送给 LLM，解析返回的 JSON
          │    → plannedAction{Done, Think, ToolName, Parallel, Reasoning}
          │
          │  ├─ if Done:
          │  │    synthesizer.Synthesize()     // ← LLM 调用 #2: 合成报告
          │  │    store.SetSuccess()
          │  │    events.emit(session_done)
          │  │    return
          │  │
          │  ├─ if Think:
          │  │    store.RecordStep(think)
          │  │    round-- (不计步数)
          │  │    continue
          │  │
          │  ├─ if Parallel:
          │  │    errgroup 并行执行多个工具
          │  │    continue
          │  │
          │  └─ if ToolName:
          │       executeToolStep()
          │         stepCtx timeout → executor.Execute(toolName, argsJSON)
          │         retry on transient error
          │         store.RecordStep()
          │         events.emit(step_start / step_complete)
          │         prometheus metrics
          │       continue
          │
          end for
        → 超出 maxSteps：尝试 auto-relay 或 fallback 合成

SSE GET /api/agent/sessions/:id/stream
  → engine.SubscribeSession(id)
    → broadcaster channel → 实时推送事件给前端
```

**Engine 支持的四种执行模式**：

| 模式 | 方法 | 特点 |
|------|------|------|
| Strategy | `executeStrategy()` | 预定义步骤，线性执行，无 LLM 规划 |
| Free-Form | `executeFreeForm()` | 完整 ReAct 循环，LLM 规划 + 工具执行 |
| Filtered Free-Form | `executeFreeFormFiltered()` | 同 Free-Form，但限制可用工具集 |
| Card Strategy | `executeCardStrategy()` | Card Deck 驱动，模板变量展开 |

---

### 1.4 与 Claude Code 的架构对比

| 维度 | Code Scalpel 当前架构 | Claude Code 架构 |
|------|----------------------|-----------------|
| **工具定义** | `ListToolInfos()` 静态列表 + `Execute()` switch 语句，24 个 case | `Tool` 接口 + `buildTool()` 工厂 + `tools.ts` 注册表，40+ 工具各自独立文件 |
| **工具元数据** | 仅 name/description/args | 含 permissions / concurrency / readOnly / destructive / category / rendering |
| **Agent 循环** | 自定义 Planner（额外 LLM 调用决定下一步）→ 执行工具 → 循环 | 原生 tool_use（LLM 直接返回 tool_use block）→ 执行工具 → 循环 |
| **每步 LLM 调用次数** | 2 次（Planner + 工具执行后的下一轮 Planner） | 1 次（LLM API call with tools 参数） |
| **CompletionProvider** | 仅 system + user 两个 prompt 字符串 | messages[] 数组 + tools 定义 + streaming + stop_reason |
| **Engine 复杂度** | ~850 行单体，含 CRUD + 执行 + metrics + events | 核心循环 ~200 行（query.ts），生命周期管理独立（QueryEngine.ts） |
| **子 Agent** | Orchestrator 硬编码分解，子任务共享 executor | AgentTool 作为普通工具注册，LLM 自主决定分解，子 Agent 独立消息历史 |
| **Agent 间通信** | 无 | SendMessageTool（请求-响应）+ TaskBoard（共享任务板） |
| **上下文压缩** | 单一截断：保留最近 3 步，旧步截断到 200 字符 | 三策略组合：autoCompact（LLM 摘要）+ snipCompact（清理）+ contextCollapse（重组） |
| **中间件 / Hook** | 无，横切关注点（timeout / retry / metrics / events）硬编码在 `executeToolStep()` | 多层 Hook 系统：settings.json 配置 pre/post 工具执行 shell 命令 |
| **权限系统** | 无 | 多层：规则 → 交互式提示 → Hook 拦截 |

---

### 1.5 关键问题详解

#### 问题 1：工具系统硬编码 — 扩展成本高

**位置**：`executor.go:51-335`

新增一个工具需要修改两处代码：

```go
// 1. 在 ListToolInfos() 中添加 ToolInfo 结构体
func (e *Neo4jToolExecutor) ListToolInfos() []ToolInfo {
    return []ToolInfo{
        {Name: "list_packages", Description: "...", Args: [...]},
        // ... 24 个硬编码条目
        // ← 新工具在这里添加
    }
}

// 2. 在 Execute() 的 switch 中添加 case
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
    switch toolName {
    case "list_packages":
        result, err = e.client.ListPackages(ctx, projectID, getString("filter"))
    // ... 24 个 case
    // ← 新工具在这里添加
    }
}
```

**影响**：
- 每次新增工具都要改 executor.go，文件持续膨胀
- 工具无自描述能力（不知道是否 read-only、是否可并行）
- 无法动态注册/注销
- 单个工具不可独立单元测试

#### 问题 2：双重 LLM 调用 — 成本翻倍

**位置**：`planner.go` + `engine.go:450-623`

当前 ReAct 循环中每一步需要两次 LLM 调用：

```
Code Scalpel 当前（每步 2 次 LLM 调用）：
┌──────────┐    ┌──────────┐    ┌──────────┐
│ Planner  │ →  │ 执行工具  │ →  │ Planner  │ → ...
│ LLM #1   │    │          │    │ LLM #3   │
└──────────┘    └──────────┘    └──────────┘
     ↓ 合成时
┌──────────┐
│Synthesizer│
│ LLM #N   │
└──────────┘

Claude Code（每步 1 次 LLM 调用）：
┌──────────────┐    ┌──────────┐    ┌──────────────┐
│ LLM API      │ →  │ 执行工具  │ →  │ LLM API      │ → ...
│ (with tools) │    │          │    │ (with tools) │
│ 返回 tool_use│    │          │    │ 返回 text    │
└──────────────┘    └──────────┘    └──────────────┘
                                         ↑ 直接结束，无需 Synthesizer
```

Planner 还需要自定义 JSON 解析（`parsePlannerResponse`），处理 markdown 代码块包裹等边缘情况，增加了不必要的复杂性。

#### 问题 3：Engine 单体化 — 职责过载

**位置**：`engine.go`（~850 行）

Engine 一个 struct 承担了 7 类职责：

1. Session CRUD（ListSessions, GetSession, CancelSession — ~80 行）
2. CardDeck CRUD（ListCardDecks, CreateCardDeck, etc. — ~100 行）
3. 四种执行模式（executeStrategy, executeFreeForm, executeFreeFormFiltered, executeCardStrategy — ~400 行）
4. 工具执行步骤（executeToolStep, executeParallelTools — ~100 行）
5. 事件广播（events.emit 散布在各处）
6. Metrics 记录（prometheus 调用散布在各处）
7. Relay 决策（auto-relay 逻辑）

每种执行模式都有相似的 panic recovery / timeout / metrics 样板代码重复出现。

#### 问题 4：CompletionProvider 接口过于简化

**位置**：`types.go:33-55`

```go
type CompletionRequest struct {
    Model        string
    SystemPrompt string
    UserPrompt   string    // ← 只有一个 string，不支持 messages[]
}
```

不支持：
- `messages[]` 多轮对话格式
- `tools` 参数（原生 tool_use）
- 流式输出（streaming）
- `stop_reason` 区分（tool_use / end_turn / max_tokens）
- 上下文历史传递

#### 问题 5：上下文管理策略单一

**位置**：`context_manager.go`

仅有一种压缩策略：保留最近 3 步完整输出，旧步骤截断到 200 字符。简单截断会导致 LLM 丢失关键上下文，可能重复调用已执行过的工具。

#### 问题 6：无真正的子 Agent 能力

`Orchestrator` 虽然支持任务分解，但存在本质局限：
- 分解逻辑硬编码（3 阶段：decompose → execute → aggregate）
- 子任务共享同一个 executor（无对话历史隔离）
- 子任务不能嵌套（无 Agent 层级）
- 无 Agent 间通信机制
- 前端看不到子任务的独立进度

---

## 第二部分：方案设计

### 2.1 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 风险 |
|------|------|------|------|------|
| **A. 渐进式重构** | 分 7 阶段在现有代码上重构，每阶段独立可交付可回滚 | 风险低，可分步验证，不影响在线服务 | 中间状态可能新旧代码并存 | 低 |
| **B. 全量重写** | 从零重新设计 `pkg/agent/` | 架构最优，无历史包袱 | 风险极高，长时间无法交付 | 高 |
| **C. Adapter 包装** | 在现有架构外层包装 Claude Code 风格接口 | 改动最小 | 治标不治本，维护两层代码 | 中 |

**选择方案 A — 渐进式重构**。

理由：每阶段独立闭环，可随时暂停不影响在线服务；每阶段都有可验证的交付物；回滚成本低。

---

### 2.2 重构路线图：7 个阶段

```
阶段 1          阶段 2          阶段 3          阶段 4          阶段 5          阶段 6          阶段 7
工具注册制  →  增强 LLM 接口 → Engine 拆分  →  中间件系统  →  子 Agent    →  上下文压缩  →  前端 API
Tool Registry   ChatProvider    AgentLoop      Middleware     SubAgent      CompactStrategy  Frontend
                                Dispatcher                   TaskBoard
```

每个阶段保持向后兼容，可独立部署验证。

---

### 阶段 1：工具注册制（Tool Registry）

**目标**：将工具从硬编码 switch 语句重构为接口驱动的注册制。

**Claude Code 对标**：`Tool.ts` 接口 + `tools.ts` 注册表 + `buildTool()` 工厂

#### 新增 Tool 接口

```go
// pkg/agent/tool.go — 新增文件

// Tool 是所有分析工具必须实现的接口。
// 每个工具自描述、自包含，灵感来自 Claude Code 的 Tool 接口。
type Tool interface {
    // 元数据
    Name() string                        // 工具唯一标识符
    Description() string                 // 给 LLM 看的工具描述
    Parameters() []ToolParam             // 参数定义（可生成 JSON Schema）

    // 能力声明
    IsReadOnly() bool                    // 是否无副作用
    IsConcurrencySafe() bool             // 是否可与其他工具并行执行
    Category() ToolCategory              // 工具分类

    // 执行
    Validate(args map[string]any) error                              // 参数校验
    Execute(ctx context.Context, args map[string]any) (any, error)   // 执行并返回结果
}

type ToolParam struct {
    Name        string   `json:"name"`
    Type        string   `json:"type"`         // "string", "integer", "array", "boolean"
    Required    bool     `json:"required"`
    Description string   `json:"description"`
    Enum        []string `json:"enum,omitempty"`
}

type ToolCategory string

const (
    ToolCategoryGraph      ToolCategory = "graph"       // 知识图谱查询
    ToolCategoryFile       ToolCategory = "file"        // 文件操作
    ToolCategoryMeta       ToolCategory = "meta"        // 元工具
    ToolCategoryGeneration ToolCategory = "generation"   // 生成类工具
)
```

#### 工具注册表

```go
// pkg/agent/registry.go — 新增文件

type ToolRegistry struct {
    mu    sync.RWMutex
    tools map[string]Tool
    order []string
}

func NewToolRegistry() *ToolRegistry
func (r *ToolRegistry) Register(tool Tool) error        // 注册工具（重名报错）
func (r *ToolRegistry) Get(name string) (Tool, bool)    // 按名查找
func (r *ToolRegistry) List() []Tool                    // 按注册顺序列出
func (r *ToolRegistry) ListByCategory(cat ToolCategory) []Tool
func (r *ToolRegistry) ToToolDefinitions() []ToolDefinition   // 生成 LLM tool_use JSON Schema
func (r *ToolRegistry) ToToolInfos() []ToolInfo               // 兼容旧 ToolInfo 格式
func (r *ToolRegistry) Filter(allowed []string) *ToolRegistry // 返回子集注册表
```

#### 迁移现有 24 个工具

每个工具一个独立文件，放在 `pkg/agent/tools/` 子包下：

```
pkg/agent/tools/
├── list_packages.go          // ListPackagesTool
├── list_package_contents.go  // ListPackageContentsTool
├── get_entity_detail.go      // GetEntityDetailTool
├── get_file_declarations.go  // GetFileDeclarationsTool
├── get_transitive_deps.go    // GetTransitiveDepsTool
├── detect_circular_deps.go   // DetectCircularDepsTool
├── get_callers.go            // GetCallersTool
├── get_callees.go            // GetCalleesTool
├── get_call_path.go          // GetCallPathTool
├── get_call_hotspots.go      // GetCallHotspotsTool
├── analyze_impact.go         // AnalyzeImpactTool
├── get_implementations.go    // GetImplementationsTool
├── get_interfaces_of.go      // GetInterfacesOfTool
├── get_field_access.go       // GetFieldAccessTool
├── detect_write_conflicts.go // DetectWriteConflictsTool
├── get_complexity_report.go  // GetComplexityReportTool
├── detect_dead_code.go       // DetectDeadCodeTool
├── get_coupling_report.go    // GetCouplingReportTool
├── get_goroutine_launches.go // GetGoroutineLaunchesTool
├── search_entities.go        // SearchEntitiesTool
├── get_source_code.go        // GetSourceCodeTool
├── execute_cypher.go         // ExecuteCypherTool
├── search_tools.go           // SearchToolsTool
├── persist_artifact.go       // PersistArtifactTool
└── register.go               // RegisterAll(registry, client, fileProvider)
```

每个工具的实现模式：

```go
// pkg/agent/tools/list_packages.go — 示例

type ListPackagesTool struct {
    client *neo4jclient.Client
}

func (t *ListPackagesTool) Name() string             { return "list_packages" }
func (t *ListPackagesTool) Description() string       { return "获取项目中所有包的列表，包含文件数、类型数、函数数统计" }
func (t *ListPackagesTool) IsReadOnly() bool          { return true }
func (t *ListPackagesTool) IsConcurrencySafe() bool   { return true }
func (t *ListPackagesTool) Category() ToolCategory    { return ToolCategoryGraph }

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

#### 向后兼容

`Neo4jToolExecutor` 保留旧接口，内部改用 ToolRegistry 分发：

```go
// executor.go — 修改

type Neo4jToolExecutor struct {
    registry     *ToolRegistry     // 新增：注册表
    client       *neo4jclient.Client
    fileProvider FileContentProvider
}

func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
    tool, ok := e.registry.Get(toolName)
    if !ok {
        return "", fmt.Errorf("unknown tool: %s", toolName)
    }
    var args map[string]any
    if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
        return "", fmt.Errorf("invalid args JSON: %w", err)
    }
    if err := tool.Validate(args); err != nil {
        return "", fmt.Errorf("validation failed: %w", err)
    }
    result, err := tool.Execute(ctx, args)
    if err != nil {
        return "", err
    }
    data, _ := json.Marshal(result)
    return string(data), nil
}
```

**核心价值**：新增工具 = 实现 `Tool` 接口 + 调用 `registry.Register()`，不改任何已有文件。

---

### 阶段 2：增强 CompletionProvider，支持原生 Tool Use

**目标**：扩展 LLM 接口，支持 `messages[]` 多轮对话和原生 `tool_use`。

**Claude Code 对标**：`services/api/claude.ts` — streaming API with tools 参数

#### 新增消息模型

```go
// pkg/agent/messages.go — 新增文件

type Role string

const (
    RoleSystem    Role = "system"
    RoleUser      Role = "user"
    RoleAssistant Role = "assistant"
    RoleTool      Role = "tool"
)

// Message 是 LLM 对话中的一条消息。
type Message struct {
    Role    Role           `json:"role"`
    Content []ContentBlock `json:"content"`
}

// ContentBlock 是消息内容块，支持 text / tool_use / tool_result 三种类型。
type ContentBlock struct {
    Type      string          `json:"type"`                // "text" | "tool_use" | "tool_result"
    Text      string          `json:"text,omitempty"`      // type=text
    ToolUseID string          `json:"id,omitempty"`        // type=tool_use: 唯一 ID
    ToolName  string          `json:"name,omitempty"`      // type=tool_use: 工具名
    Input     json.RawMessage `json:"input,omitempty"`     // type=tool_use: 参数 JSON
    Content   string          `json:"content,omitempty"`   // type=tool_result: 执行结果
    IsError   bool            `json:"is_error,omitempty"`  // type=tool_result: 是否失败
}

type StopReason string

const (
    StopReasonEndTurn   StopReason = "end_turn"    // LLM 决定结束对话
    StopReasonToolUse   StopReason = "tool_use"    // LLM 要求调用工具
    StopReasonMaxTokens StopReason = "max_tokens"  // 达到 token 上限
)
```

#### 扩展 CompletionProvider

```go
// pkg/agent/types.go — 修改（新增接口，旧接口保留）

// ChatCompletionProvider 支持多轮对话和原生 tool_use 的 LLM 接口。
type ChatCompletionProvider interface {
    CompletionProvider    // 嵌入旧接口，保持向后兼容

    // ChatComplete 发送多轮对话请求。
    ChatComplete(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error)

    // SupportsToolUse 返回是否支持原生 tool_use。
    // true: 使用原生 tool_use 循环；false: fallback 到 Planner 模式
    SupportsToolUse() bool
}

type ChatCompletionRequest struct {
    Model        string
    SystemPrompt string
    Messages     []Message
    Tools        []ToolDefinition   // LLM tool_use 格式
    MaxTokens    int
    Temperature  float64
}

type ToolDefinition struct {
    Name        string         `json:"name"`
    Description string         `json:"description"`
    InputSchema map[string]any `json:"input_schema"`  // JSON Schema
}

type ChatCompletionResult struct {
    Provider         string
    Model            string
    Content          []ContentBlock   // 可能包含 text + tool_use 混合
    StopReason       StopReason
    PromptTokens     int
    CompletionTokens int
}
```

#### 两种循环模式自动切换

```go
// 运行时根据 LLM 能力自动选择：
//
// ┌──────────────────────────────────────────────────────────┐
// │  llm.SupportsToolUse() == true?                          │
// │     ↙ yes                          ↘ no                  │
// │  原生 Tool Use 模式               Planner 模式（现有）    │
// │  LLM API → tool_use blocks        Planner LLM → JSON    │
// │  → 执行工具 → tool_result          → 解析 → 执行工具     │
// │  → 再次 LLM API → 直到 end_turn    → 再次 Planner       │
// │  无需 Synthesizer                  最后 Synthesizer      │
// └──────────────────────────────────────────────────────────┘
```

**核心价值**：Claude 等支持 tool_use 的 LLM 每步节省一次 API 调用，成本减半；DeepSeek 等不支持的自动 fallback。

---

### 阶段 3：Engine 拆分与 Agent Loop 重构

**目标**：将 850 行的 Engine 拆分为职责清晰的子模块。

**Claude Code 对标**：`query.ts`（~200 行纯循环）+ `QueryEngine.ts`（生命周期管理）

#### 拆分后的模块结构

```
当前 Engine（~850 行，7 类职责）
     ↓ 拆分为 4 个模块

┌──────────────────────────────────────────┐
│  AgentLoop (loop.go)        ~200 行      │
│  核心执行循环，只关心 stop_reason        │
│  ├─ Run()                                │
│  │   ├─ runNativeToolUse()  原生模式     │
│  │   └─ runPlannerBased()   兼容模式     │
│  └─ 不包含 CRUD / metrics / events       │
├──────────────────────────────────────────┤
│  SessionManager (session_mgr.go) ~150 行 │
│  Session + CardDeck 生命周期管理         │
│  ├─ Create / Get / List / Cancel         │
│  ├─ CardDeck CRUD                        │
│  └─ SessionToDeck                        │
├──────────────────────────────────────────┤
│  ToolDispatcher (dispatcher.go)  ~150 行 │
│  工具分发 + 中间件链                     │
│  ├─ Dispatch(toolName, args)             │
│  ├─ DispatchParallel(calls)              │
│  └─ Use(middleware) 注册中间件           │
├──────────────────────────────────────────┤
│  Engine (engine.go)              ~100 行 │
│  精简为组装器，组合上述模块              │
│  ├─ NewEngine()                          │
│  ├─ RunAsk() / RunAnalyze() / RunCard()  │
│  └─ 委派给 AgentLoop + SessionManager    │
└──────────────────────────────────────────┘
```

#### 核心循环实现

```go
// pkg/agent/loop.go — 新增文件

type AgentLoop struct {
    llm        ChatCompletionProvider
    registry   *ToolRegistry
    dispatcher *ToolDispatcher
    contextMgr *ContextManager
    events     *broadcaster
    store      *SessionStore
    cfg        config.AgentConfig
}

// Run 根据 LLM 能力自动选择循环模式。
func (l *AgentLoop) Run(ctx context.Context, session *Session) error {
    if provider, ok := l.llm.(ChatCompletionProvider); ok && provider.SupportsToolUse() {
        return l.runNativeToolUse(ctx, session)
    }
    return l.runPlannerBased(ctx, session)
}

// runNativeToolUse — 原生 tool_use 循环（核心约 50 行）。
func (l *AgentLoop) runNativeToolUse(ctx context.Context, session *Session) error {
    messages := session.InitialMessages()
    tools := l.registry.ToToolDefinitions()

    for round := 0; round < l.cfg.MaxSteps; round++ {
        result, err := l.llm.ChatComplete(ctx, ChatCompletionRequest{
            SystemPrompt: session.SystemPrompt,
            Messages:     messages,
            Tools:        tools,
        })
        if err != nil {
            return err
        }

        messages = append(messages, Message{Role: RoleAssistant, Content: result.Content})

        switch result.StopReason {
        case StopReasonEndTurn:
            return session.Complete(extractText(result.Content))

        case StopReasonToolUse:
            toolResults := l.dispatcher.ExecuteAll(ctx, extractToolUses(result.Content))
            messages = append(messages, Message{Role: RoleTool, Content: toolResults})

        case StopReasonMaxTokens:
            messages = l.contextMgr.Compact(ctx, messages)
        }

        if l.contextMgr.IsBudgetCritical(result.PromptTokens) {
            messages = l.contextMgr.Compact(ctx, messages)
        }
    }

    return session.Complete("max steps reached")
}
```

**核心价值**：循环代码极简，不关心工具数量，只关心 `stop_reason`。所有横切关注点通过中间件处理。

---

### 阶段 4：工具执行中间件（Hook 系统）

**目标**：将 `executeToolStep()` 中硬编码的横切关注点（超时、重试、metrics、事件广播、持久化）提取为可插拔中间件。

**Claude Code 对标**：`utils/hooks/` — pre/post tool execution hooks

#### 中间件接口

```go
// pkg/agent/middleware.go — 新增文件

type ToolMiddleware interface {
    Before(ctx context.Context, toolName string, args map[string]any) error
    After(ctx context.Context, toolName string, args map[string]any, result any, err error) (any, error)
}
```

#### ToolDispatcher 实现

```go
// pkg/agent/dispatcher.go — 新增文件

type ToolDispatcher struct {
    registry    *ToolRegistry
    middlewares []ToolMiddleware
}

func (d *ToolDispatcher) Use(mw ToolMiddleware)

func (d *ToolDispatcher) Dispatch(ctx context.Context, name string, args map[string]any) (any, error) {
    tool, ok := d.registry.Get(name)
    if !ok { return nil, fmt.Errorf("unknown tool: %s", name) }

    for _, mw := range d.middlewares { mw.Before(ctx, name, args) }
    result, err := tool.Execute(ctx, args)
    for _, mw := range d.middlewares { result, err = mw.After(ctx, name, args, result, err) }
    return result, err
}

func (d *ToolDispatcher) DispatchParallel(ctx context.Context, calls []ToolCall) []ToolResult {
    // errgroup 并行执行，每个调用走完整中间件链
}
```

#### 内置中间件（替代 engine.go 硬编码逻辑）

| 中间件 | 替代的硬编码逻辑 | 可配置项 |
|--------|-----------------|---------|
| `TimeoutMiddleware` | `stepCtx, stepCancel := context.WithTimeout(...)` | `Timeout time.Duration` |
| `RetryMiddleware` | `if isTransientError(err) { retry }` | `MaxRetries int` |
| `MetricsMiddleware` | `metrics.AgentToolCallDuration.Observe(...)` | Prometheus registry |
| `BroadcastMiddleware` | `events.emit(step_start)` / `events.emit(step_complete)` | `Events *broadcaster` |
| `PersistMiddleware` | `store.RecordStep(...)` | `Store *SessionStore` |
| `LoggingMiddleware` | `slog.Error("agent: ...")` | Log level |

```go
// 组装示例
dispatcher := NewToolDispatcher(registry)
dispatcher.Use(&TimeoutMiddleware{Timeout: cfg.StepTimeout})
dispatcher.Use(&RetryMiddleware{MaxRetries: 1})
dispatcher.Use(&MetricsMiddleware{})
dispatcher.Use(&BroadcastMiddleware{Events: events})
dispatcher.Use(&PersistMiddleware{Store: store})
```

**核心价值**：每个中间件独立启用/禁用/配置，可在前端管理界面调整（满足"前端可配置"原则）。

---

### 阶段 5：子 Agent 系统

**目标**：引入子 Agent 机制，支持 LLM 自主决定任务分解。

**Claude Code 对标**：`AgentTool` + `forkSubagent.ts` + `InProcessTeammateTask`

#### Agent 实体

```go
// pkg/agent/agent.go — 新增文件

type Agent struct {
    ID        uuid.UUID
    ParentID  *uuid.UUID         // nil = 顶级 Agent
    SessionID uuid.UUID
    Loop      *AgentLoop
    Registry  *ToolRegistry      // 可以是父级的子集
    Messages  []Message          // 独立对话历史（隔离）
    Status    AgentStatus
}
```

#### SpawnAgent 作为标准工具注册

```go
// pkg/agent/tools/spawn_agent.go — 新增文件

type SpawnAgentTool struct {
    engine *Engine
}

func (t *SpawnAgentTool) Name() string { return "spawn_agent" }
func (t *SpawnAgentTool) Description() string {
    return "启动一个子 Agent 来处理复杂的独立子任务。子 Agent 拥有独立的对话历史和工具集，" +
           "适合需要多步推理的子问题。使用场景：并行分析多个模块、独立调查某个子问题。"
}
func (t *SpawnAgentTool) IsReadOnly() bool          { return true }
func (t *SpawnAgentTool) IsConcurrencySafe() bool   { return true }
func (t *SpawnAgentTool) Category() ToolCategory    { return ToolCategoryMeta }

func (t *SpawnAgentTool) Execute(ctx context.Context, args map[string]any) (any, error) {
    prompt := args["prompt"].(string)
    allowedTools, _ := args["allowed_tools"].([]string)

    child := t.engine.SpawnChild(ctx, SpawnOptions{
        Prompt:       prompt,
        AllowedTools: allowedTools,
        MaxSteps:     10,
    })

    result, err := child.RunSync(ctx)
    return result, err
}
```

#### Agent 间通信（TaskBoard）

```go
// pkg/agent/taskboard.go — 新增文件

type TaskBoard struct {
    mu    sync.RWMutex
    tasks map[uuid.UUID]*AgentTask
}

type AgentTask struct {
    ID          uuid.UUID
    Description string
    AssignedTo  *uuid.UUID
    Status      string     // "pending" | "in_progress" | "done" | "failed"
    Result      string
    CreatedAt   time.Time
}
```

**核心价值**：
- 任务分解从硬编码 `Orchestrator` 变为 LLM 自主决策（通过 `spawn_agent` 工具）
- 子 Agent 对话历史隔离，不污染父 Agent 上下文
- 前端可展示 Agent 树形结构和各自进度
- 可替代现有 `orchestrator.go`

---

### 阶段 6：多策略上下文压缩

**目标**：替代当前的简单截断策略，提供多种可组合的压缩策略。

**Claude Code 对标**：`services/compact/` — autoCompact + snipCompact + contextCollapse

#### 压缩策略接口

```go
// pkg/agent/compact.go — 新增文件

type CompactStrategy interface {
    Name() string
    Compact(ctx context.Context, messages []Message) ([]Message, error)
}
```

#### 三种内置策略

| 策略 | 说明 | 对标 Claude Code |
|------|------|-----------------|
| `TruncateStrategy` | 保留最近 N 步完整，旧步截断到 M 字符（当前行为） | — |
| `SummarizeStrategy` | 调用 LLM 将旧消息摘要为一段总结性文本 | autoCompact |
| `SnipStrategy` | 移除失败步骤、空结果、过期标记 | snipCompact |

#### 增强 ContextManager

```go
type ContextManager struct {
    budget     int
    strategies []CompactStrategy   // 按优先级执行：snip → truncate → summarize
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

**核心价值**：LLM 摘要压缩保留关键信息，避免重复工具调用；多策略按需组合。

---

### 阶段 7：前端 API 增强 + 事件流升级

**目标**：所有新增能力通过 API 暴露给前端，满足"前端可配置可展示"原则。

#### 新增 API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/agent/tools` | 返回所有工具元数据（名称、分类、参数 schema、能力声明） |
| GET | `/api/agent/tools/:name` | 返回单个工具详情 |
| GET | `/api/agent/sessions/:id/agents` | 返回 Session 的 Agent 层级树 |
| GET | `/api/agent/sessions/:id/messages` | 返回原始 messages 历史 |
| POST | `/api/agent/sessions/:id/compact` | 手动触发上下文压缩 |

#### 新增 SSE 事件类型

```json
{"type": "tool_use",        "data": {"tool_name": "...", "args": {...}, "tool_use_id": "..."}}
{"type": "tool_result",     "data": {"tool_use_id": "...", "result": "...", "is_error": false}}
{"type": "text_delta",      "data": {"text": "..."}}
{"type": "agent_spawn",     "data": {"child_id": "...", "parent_id": "...", "prompt": "..."}}
{"type": "agent_done",      "data": {"agent_id": "...", "result": "..."}}
{"type": "context_compact", "data": {"strategy": "summarize", "before_tokens": 50000, "after_tokens": 15000}}
```

现有事件类型（`step_start`, `step_complete`, `session_done`, `error`）保持不变。

#### 前端 TypeScript 类型（新增）

```typescript
interface ToolMeta {
  name: string
  description: string
  category: 'graph' | 'file' | 'meta' | 'generation'
  parameters: ToolParam[]
  isReadOnly: boolean
  isConcurrencySafe: boolean
}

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

## 第三部分：前端 QA/Agent 模块同步重构

### 3.1 前端现状分析

#### 当前前端架构

```
web/app/src/
├── lib/api.ts                              # 中央 API 客户端 + 所有类型定义 (~1676 行)
├── app/(dashboard)/codesets/[id]/
│   ├── agent/
│   │   ├── page.tsx                        # Agent 主页：策略卡片 + 多 Session SSE 流
│   │   ├── run/[slug]/page.tsx             # Card Deck 执行页：配置 + 实时步骤展示
│   │   └── decks/page.tsx                  # Deck 管理页：CRUD + 步骤编辑器
│   └── qa/page.tsx                         # QA 聊天页：SSE 流式对话 + 工具调用展示
└── components/ui/                          # Radix UI 基础组件
```

#### 当前类型定义（api.ts:1553-1622）

```typescript
// 当前 — 扁平的、面向旧 Planner 模式的类型
interface AgentSession {
    id, project_id, task_type, strategy, status, step_count,
    result, error_message, card_deck_id, artifact_id, ...
}

interface AgentStep {
    step_number, step_type, tool_name, tool_input, tool_output,
    reasoning, duration_ms, status
}

interface ToolInfo {
    name, description,
    args: { name, type, required, description }[],
    example?
}
```

#### 当前 SSE 事件处理

**Agent Session 流**（4 种事件）：
| 事件 | 数据 | 用途 |
|------|------|------|
| `step_start` | `{step_number, step_type, tool_name?, reasoning?}` | 步骤开始 |
| `step_complete` | `{step_number, status, duration_ms}` | 步骤完成 |
| `session_done` | `{status, result?, error_message?}` | 会话结束 |
| `error` | `{error_message}` | 错误 |

**QA 流**（8 种事件）：
| 事件 | 数据 | 用途 |
|------|------|------|
| `thinking` | `{reasoning?, tool?, status?}` | LLM 思考 |
| `tool_start` | `{tool_name, reasoning?}` | 工具开始 |
| `tool_result` | `{status, output?, error?, duration_ms?}` | 工具结果 |
| `answering` | — | 开始合成 |
| `delta` | `{content}` | 增量文本 |
| `pipeline` | `{steps[], total_ms?, usage?}` | 执行链 |
| `retrieval` | `{sources[]}` | 检索源 |
| `done` / `error` | 完成/错误 | 结束 |

#### 前端核心问题

| 问题 | 说明 |
|------|------|
| **Agent 和 QA 是两套独立的 SSE 协议** | Agent 用 `GET /agent/sessions/:id/stream`（4 事件），QA 用 `POST /graph/qa`（8 事件），事件格式不统一 |
| **ToolInfo 类型缺少元数据** | 没有 `category`、`isReadOnly`、`isConcurrencySafe` 等字段 |
| **无 Agent 层级展示** | 当前只有扁平的 step 列表，无法展示子 Agent 树形结构 |
| **无原生 tool_use 事件支持** | 当前事件基于 Planner 模式（step_start/step_complete），不支持 `tool_use` / `tool_result` / `text_delta` |
| **工具调用细节不透明** | Agent 页面只展示工具名和状态图标，不展示输入参数和输出内容 |
| **两个页面大量重复逻辑** | Agent page.tsx (~800 行) 和 QA page.tsx (~900 行) 都各自实现了 SSE 解析、步骤渲染、状态管理 |

---

### 3.2 前端重构方案

前端重构与后端 7 阶段对齐，每阶段同步交付前端适配。

#### 阶段 F1：增强 ToolInfo 类型（对齐后端阶段 1）

**目标**：前端类型匹配后端 Tool 接口的自描述元数据。

```typescript
// lib/api.ts — 替换旧 ToolInfo

/** 工具元数据 — 对齐后端 Tool 接口 */
export interface ToolMeta {
    name: string
    description: string
    category: 'graph' | 'file' | 'meta' | 'generation'
    parameters: ToolParam[]
    isReadOnly: boolean
    isConcurrencySafe: boolean
}

export interface ToolParam {
    name: string
    type: 'string' | 'integer' | 'array' | 'boolean'
    required: boolean
    description: string
    enum?: string[]
}

// API 方法更新
agent: {
    listTools: () => fetchApi<{ tools: ToolMeta[] }>('/agent/tools'),
    getToolDetail: (name: string) => fetchApi<ToolMeta>(`/agent/tools/${name}`),
}
```

**前端展示增强**：

```tsx
// components/tool-badge.tsx — 新增
// 根据 category 显示不同颜色标签，悬浮显示参数 schema

function ToolBadge({ tool }: { tool: ToolMeta }) {
    const colors = {
        graph: 'bg-blue-100 text-blue-800',
        file: 'bg-green-100 text-green-800',
        meta: 'bg-purple-100 text-purple-800',
        generation: 'bg-orange-100 text-orange-800',
    }
    return (
        <Tooltip content={<ToolParamSchema params={tool.parameters} />}>
            <Badge className={colors[tool.category]}>
                {tool.isReadOnly && <Eye className="h-3 w-3 mr-1" />}
                {tool.name}
            </Badge>
        </Tooltip>
    )
}
```

**Deck Editor 增强**：工具选择器从纯文本下拉框升级为分类分组 + 参数预览：

```tsx
// decks/page.tsx — 工具选择器升级
<ToolSelector
    tools={toolsMeta}
    value={step.tool_name}
    onChange={(name) => updateStep(i, { tool_name: name })}
    groupBy="category"                    // 按分类分组
    showParams                            // 选中后展示参数模板
    showConcurrencyBadge                  // 标记可并行工具
/>
```

---

#### 阶段 F2：统一消息模型 + 支持原生 tool_use 事件（对齐后端阶段 2-3）

**目标**：统一 Agent 流和 QA 流的事件模型，支持后端原生 tool_use 模式输出。

##### 统一消息类型

```typescript
// lib/types/messages.ts — 新增文件

/** 对齐后端 ContentBlock */
export interface ContentBlock {
    type: 'text' | 'tool_use' | 'tool_result'
    // type=text
    text?: string
    // type=tool_use
    id?: string           // tool_use_id
    name?: string         // 工具名
    input?: Record<string, unknown>
    // type=tool_result
    tool_use_id?: string
    content?: string
    is_error?: boolean
}

/** 统一的 Agent 消息 */
export interface AgentMessage {
    role: 'user' | 'assistant' | 'tool'
    content: ContentBlock[]
    timestamp?: string
}
```

##### 增强 SSE 事件类型

```typescript
// lib/types/events.ts — 新增文件

/** 统一的 Agent SSE 事件 */
export type AgentEvent =
    // === 现有事件（保持兼容）===
    | { type: 'step_start';     data: StepStartData }
    | { type: 'step_complete';  data: StepCompleteData }
    | { type: 'session_done';   data: SessionDoneData }
    | { type: 'error';          data: ErrorData }
    // === 新增事件（原生 tool_use 模式）===
    | { type: 'tool_use';       data: ToolUseData }
    | { type: 'tool_result';    data: ToolResultData }
    | { type: 'text_delta';     data: TextDeltaData }
    // === 新增事件（子 Agent）===
    | { type: 'agent_spawn';    data: AgentSpawnData }
    | { type: 'agent_done';     data: AgentDoneData }
    // === 新增事件（上下文管理）===
    | { type: 'context_compact'; data: ContextCompactData }

interface ToolUseData {
    tool_use_id: string
    tool_name: string
    args: Record<string, unknown>
}

interface ToolResultData {
    tool_use_id: string
    result: string
    is_error: boolean
    duration_ms?: number
}

interface TextDeltaData {
    text: string
}

interface AgentSpawnData {
    child_id: string
    parent_id: string
    prompt: string
    allowed_tools?: string[]
}

interface AgentDoneData {
    agent_id: string
    result: string
    status: 'done' | 'failed'
}

interface ContextCompactData {
    strategy: string
    before_tokens: number
    after_tokens: number
}
```

##### 统一 SSE Stream Hook

当前 Agent 页面和 QA 页面各自内联了 SSE 解析和状态管理逻辑（分别 ~80 行和 ~140 行重复代码）。提取为统一的 Hook：

```typescript
// hooks/useAgentStream.ts — 新增文件

interface AgentStreamState {
    status: 'idle' | 'running' | 'done' | 'failed'
    messages: AgentMessage[]         // 原生 tool_use 模式的完整消息历史
    steps: LiveStep[]                // 兼容旧 Planner 模式的步骤列表
    agents: AgentNode[]              // 子 Agent 树
    result: string | null
    error: string | null
    textDelta: string                // 流式文本累积
    compactEvents: ContextCompactData[]
}

export function useAgentStream(sessionId: string | null) {
    const [state, dispatch] = useReducer(agentStreamReducer, initialState)

    useEffect(() => {
        if (!sessionId) return
        const controller = new AbortController()

        ;(async () => {
            dispatch({ type: 'START' })
            try {
                for await (const { event, data } of api.agent.stream(sessionId)) {
                    dispatch({ type: event, payload: data })
                }
            } catch (err) {
                dispatch({ type: 'STREAM_ERROR', payload: err })
            } finally {
                dispatch({ type: 'STREAM_END' })
            }
        })()

        return () => controller.abort()
    }, [sessionId])

    return state
}

// Reducer 统一处理所有事件类型（新旧兼容）
function agentStreamReducer(state: AgentStreamState, action: { type: string; payload?: unknown }): AgentStreamState {
    switch (action.type) {
        // 旧事件（Planner 模式）
        case 'step_start':
            return { ...state, steps: [...state.steps, toLiveStep(action.payload)] }
        case 'step_complete':
            return { ...state, steps: updateStep(state.steps, action.payload) }
        case 'session_done':
            return { ...state, status: 'done', result: action.payload.result }

        // 新事件（原生 tool_use 模式）
        case 'tool_use':
            return { ...state, messages: appendToolUse(state.messages, action.payload) }
        case 'tool_result':
            return { ...state, messages: appendToolResult(state.messages, action.payload) }
        case 'text_delta':
            return { ...state, textDelta: state.textDelta + action.payload.text }

        // 子 Agent 事件
        case 'agent_spawn':
            return { ...state, agents: addChildAgent(state.agents, action.payload) }
        case 'agent_done':
            return { ...state, agents: updateAgentStatus(state.agents, action.payload) }

        // 上下文压缩事件
        case 'context_compact':
            return { ...state, compactEvents: [...state.compactEvents, action.payload] }

        default:
            return state
    }
}
```

**核心价值**：
- Agent 页面和 QA 页面共用一个 Hook，消除 ~220 行重复的 SSE 处理代码
- 通过 Reducer 模式统一处理新旧事件，自动兼容 Planner 模式和原生 tool_use 模式
- 子 Agent 事件自动建树，无需页面组件关心层级逻辑

---

#### 阶段 F3：Agent 执行可视化升级（对齐后端阶段 3-4）

**目标**：从扁平步骤列表升级为丰富的执行流可视化。

##### 工具调用详情展开

当前 Agent 页面的步骤只显示工具名 + 状态图标。升级为可展开的详情面板：

```tsx
// components/agent/tool-call-card.tsx — 新增

interface ToolCallCardProps {
    toolUse: ToolUseData
    toolResult?: ToolResultData
    toolMeta?: ToolMeta        // 从 Registry 获取的工具元数据
}

function ToolCallCard({ toolUse, toolResult, toolMeta }: ToolCallCardProps) {
    const [expanded, setExpanded] = useState(false)

    return (
        <div className="border rounded-lg">
            {/* 标题行：工具名 + 分类标签 + 状态 + 耗时 */}
            <div className="flex items-center gap-2 px-3 py-2 cursor-pointer"
                 onClick={() => setExpanded(!expanded)}>
                <StatusIcon status={toolResult?.is_error ? 'failed' : toolResult ? 'success' : 'running'} />
                <span className="font-mono text-sm">{toolUse.tool_name}</span>
                {toolMeta && <CategoryBadge category={toolMeta.category} />}
                {toolResult?.duration_ms && (
                    <span className="ml-auto text-xs text-muted-foreground">
                        {toolResult.duration_ms}ms
                    </span>
                )}
                <ChevronIcon expanded={expanded} />
            </div>

            {/* 展开详情：输入参数 + 输出结果 */}
            {expanded && (
                <div className="border-t px-3 py-2 space-y-2">
                    <div>
                        <label className="text-xs font-semibold text-muted-foreground">输入参数</label>
                        <pre className="text-xs bg-muted p-2 rounded overflow-auto max-h-40">
                            {JSON.stringify(toolUse.args, null, 2)}
                        </pre>
                    </div>
                    {toolResult && (
                        <div>
                            <label className="text-xs font-semibold text-muted-foreground">
                                {toolResult.is_error ? '错误' : '输出结果'}
                            </label>
                            <pre className={cn(
                                "text-xs p-2 rounded overflow-auto max-h-60",
                                toolResult.is_error ? "bg-red-50 text-red-800" : "bg-muted"
                            )}>
                                {toolResult.result}
                            </pre>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
```

##### 流式文本渲染

当前 Agent 模式必须等合成完成才显示结果。原生 tool_use 模式下，LLM 的 text 输出可以流式展示：

```tsx
// components/agent/streaming-text.tsx — 新增

function StreamingText({ text, isStreaming }: { text: string; isStreaming: boolean }) {
    return (
        <div className="prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {text}
            </ReactMarkdown>
            {isStreaming && <span className="animate-pulse">▊</span>}
        </div>
    )
}
```

##### 执行时间线视图

将步骤列表替换为时间线视图，清晰展示 LLM 思考 → 工具调用 → LLM 回复的交替过程：

```tsx
// components/agent/execution-timeline.tsx — 新增

function ExecutionTimeline({ messages, steps, agents }: {
    messages: AgentMessage[]     // 原生 tool_use 模式
    steps: LiveStep[]            // 兼容 Planner 模式
    agents: AgentNode[]          // 子 Agent
}) {
    // 自动选择渲染模式
    if (messages.length > 0) {
        return <NativeToolUseTimeline messages={messages} agents={agents} />
    }
    return <PlannerModeTimeline steps={steps} />
}

// 原生 tool_use 模式：按消息交替展示
function NativeToolUseTimeline({ messages, agents }: { ... }) {
    return (
        <div className="space-y-3">
            {messages.map((msg, i) => {
                if (msg.role === 'assistant') {
                    return msg.content.map((block, j) => {
                        if (block.type === 'text')
                            return <StreamingText key={`${i}-${j}`} text={block.text!} />
                        if (block.type === 'tool_use')
                            return <ToolCallCard key={`${i}-${j}`} toolUse={block} />
                    })
                }
                if (msg.role === 'tool') {
                    return msg.content.map((block, j) => (
                        <ToolResultInline key={`${i}-${j}`} result={block} />
                    ))
                }
            })}
            {agents.length > 0 && <AgentTree agents={agents} />}
        </div>
    )
}

// Planner 模式：保持现有步骤列表样式（兼容）
function PlannerModeTimeline({ steps }: { steps: LiveStep[] }) {
    // 基本保持现有渲染逻辑不变
    return (
        <div className="space-y-1">
            {steps.map(step => <StepRow key={step.step_number} step={step} />)}
        </div>
    )
}
```

---

#### 阶段 F4：子 Agent 树形展示（对齐后端阶段 5）

**目标**：当 LLM 调用 `spawn_agent` 工具时，前端展示 Agent 层级关系和各自进度。

```typescript
// lib/types/agent.ts — 新增

export interface AgentNode {
    id: string
    parentId: string | null
    sessionId: string
    status: 'idle' | 'running' | 'done' | 'failed'
    prompt: string
    result?: string
    children: AgentNode[]
    steps: LiveStep[]              // 各 Agent 的独立步骤
    messages: AgentMessage[]       // 各 Agent 的独立消息历史
}
```

```tsx
// components/agent/agent-tree.tsx — 新增

function AgentTree({ agents }: { agents: AgentNode[] }) {
    const rootAgents = agents.filter(a => a.parentId === null)

    return (
        <div className="border rounded-lg p-3">
            <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1">
                <GitBranch className="h-3 w-3" /> Agent 执行树
            </h4>
            {rootAgents.map(agent => (
                <AgentNodeView key={agent.id} agent={agent} depth={0} />
            ))}
        </div>
    )
}

function AgentNodeView({ agent, depth }: { agent: AgentNode; depth: number }) {
    const [expanded, setExpanded] = useState(agent.status === 'running')

    return (
        <div style={{ marginLeft: depth * 16 }}>
            {/* Agent 节点头 */}
            <div className="flex items-center gap-2 py-1 cursor-pointer"
                 onClick={() => setExpanded(!expanded)}>
                <StatusIcon status={agent.status} />
                <span className="text-sm font-medium truncate max-w-xs">
                    {agent.prompt.slice(0, 60)}
                </span>
                {agent.children.length > 0 && (
                    <Badge variant="outline" className="text-xs">
                        {agent.children.length} 子任务
                    </Badge>
                )}
                <ChevronIcon expanded={expanded} />
            </div>

            {/* 展开：显示该 Agent 的执行详情 */}
            {expanded && (
                <div className="ml-4 border-l pl-3">
                    {agent.result ? (
                        <div className="text-xs text-muted-foreground bg-muted p-2 rounded">
                            {agent.result.slice(0, 200)}...
                        </div>
                    ) : (
                        <ExecutionTimeline
                            messages={agent.messages}
                            steps={agent.steps}
                            agents={[]}
                        />
                    )}

                    {/* 递归渲染子 Agent */}
                    {agent.children.map(child => (
                        <AgentNodeView key={child.id} agent={child} depth={depth + 1} />
                    ))}
                </div>
            )}
        </div>
    )
}
```

**新增 API**：

```typescript
// api.ts — 新增
agent: {
    getAgentTree: (sessionId: string) =>
        fetchApi<{ agents: AgentNode[] }>(`/agent/sessions/${sessionId}/agents`),

    getMessages: (sessionId: string) =>
        fetchApi<{ messages: AgentMessage[] }>(`/agent/sessions/${sessionId}/messages`),
}
```

---

#### 阶段 F5：上下文压缩可视化（对齐后端阶段 6）

**目标**：当后端触发上下文压缩时，前端显示压缩通知。

```tsx
// components/agent/compact-indicator.tsx — 新增

function CompactIndicator({ events }: { events: ContextCompactData[] }) {
    if (events.length === 0) return null

    return (
        <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 px-3 py-1.5 rounded">
            <Scissors className="h-3 w-3" />
            <span>
                上下文压缩：{events[events.length - 1].strategy} 策略，
                {events[events.length - 1].before_tokens.toLocaleString()} →
                {events[events.length - 1].after_tokens.toLocaleString()} tokens
            </span>
        </div>
    )
}
```

---

#### 阶段 F6：QA 页面统一（对齐后端阶段 2-3）

**目标**：QA 页面改用与 Agent 相同的后端接口和事件流，消除双协议问题。

##### 当前问题

QA 页面使用 `POST /graph/qa`（独立 SSE 协议，8 种事件），Agent 页面使用 `GET /agent/sessions/:id/stream`（4 种事件）。后端重构后两者应统一为 Agent Session 流。

##### 改造方案

```
当前：
  QA 页面 → POST /graph/qa (独立 SSE) → 8 种自定义事件 → 自定义状态管理
  Agent 页面 → POST /agent/ask → GET /stream (SSE) → 4 种事件 → 独立状态管理

重构后：
  QA 页面 → POST /agent/ask (统一入口)
          → GET /agent/sessions/:id/stream (统一 SSE)
          → useAgentStream() (统一 Hook)
          → ExecutionTimeline + StreamingText (统一组件)
```

QA 页面从"自己处理 SSE"改为"创建 Agent Session + 复用 useAgentStream Hook"：

```tsx
// qa/page.tsx — 重构后的核心逻辑

function QAPage() {
    const [sessionId, setSessionId] = useState<string | null>(null)
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])

    // 复用统一的 Agent Stream Hook
    const stream = useAgentStream(sessionId)

    const handleSend = async (text: string) => {
        // 通过 Agent ask 接口创建 Session
        const { session_id } = await api.agent.ask(projectId, {
            query: text,
            options: { mode: 'qa', history: JSON.stringify(buildHistory(chatHistory)) }
        })
        setSessionId(session_id)
    }

    // 当 stream 完成时，追加到聊天历史
    useEffect(() => {
        if (stream.status === 'done' && stream.result) {
            setChatHistory(prev => [...prev, {
                role: 'assistant',
                content: stream.result!,
                toolSteps: stream.steps,
                // ...
            }])
            setSessionId(null)  // 清空以等待下一轮
        }
    }, [stream.status])

    return (
        <div>
            {/* 聊天历史 */}
            {chatHistory.map(msg => <ChatBubble key={msg.id} message={msg} />)}

            {/* 当前正在执行的 Session — 流式展示 */}
            {sessionId && (
                <div className="space-y-2">
                    {stream.textDelta && (
                        <StreamingText text={stream.textDelta} isStreaming={stream.status === 'running'} />
                    )}
                    <ExecutionTimeline
                        messages={stream.messages}
                        steps={stream.steps}
                        agents={stream.agents}
                    />
                    <CompactIndicator events={stream.compactEvents} />
                </div>
            )}

            {/* 输入框 */}
            <ChatInput onSend={handleSend} disabled={!!sessionId} />
        </div>
    )
}
```

**核心价值**：
- QA 页面不再维护独立的 SSE 解析逻辑（删除 ~140 行重复代码）
- QA 和 Agent 共用同一套事件流、状态管理、可视化组件
- QA 自动获得所有 Agent 新能力（子 Agent、上下文压缩、工具详情展示）

---

#### 阶段 F7：Deck Editor 增强 + 中间件配置界面（对齐后端阶段 4）

**目标**：Deck 编辑器支持新的工具元数据，增加中间件可视化配置。

##### Deck Editor 增强

```tsx
// decks/page.tsx — DeckEditor 升级

function DeckEditor({ deck, tools }: { deck: CardDeck; tools: ToolMeta[] }) {
    // 工具按分类分组展示
    const toolsByCategory = useMemo(() =>
        Object.groupBy(tools, t => t.category), [tools])

    return (
        <div className="space-y-4">
            {/* ... 现有字段 ... */}

            {/* 工具选择 — 分类视图 */}
            <div>
                <label>允许的工具</label>
                {Object.entries(toolsByCategory).map(([cat, catTools]) => (
                    <div key={cat}>
                        <h5 className="text-xs font-semibold">{categoryLabels[cat]}</h5>
                        {catTools.map(tool => (
                            <ToolCheckbox
                                key={tool.name}
                                tool={tool}
                                checked={allowedTools.includes(tool.name)}
                                onChange={toggle}
                            />
                        ))}
                    </div>
                ))}
            </div>

            {/* 步骤编辑 — 参数提示 */}
            {steps.map((step, i) => (
                <StepEditor
                    key={i}
                    step={step}
                    toolMeta={tools.find(t => t.name === step.tool_name)}
                    onUpdate={(s) => updateStep(i, s)}
                />
            ))}
        </div>
    )
}

// StepEditor 现在可以根据 ToolMeta.parameters 自动生成参数表单
function StepEditor({ step, toolMeta }: { step: StrategyStep; toolMeta?: ToolMeta }) {
    return (
        <div>
            <ToolSelector ... />
            {toolMeta && (
                <div className="text-xs text-muted-foreground">
                    参数：{toolMeta.parameters.map(p =>
                        <code key={p.name}>{p.name}{p.required ? '*' : ''}</code>
                    ).join(', ')}
                </div>
            )}
            <textarea value={step.args_template} ... />
        </div>
    )
}
```

---

### 3.3 前端文件变更清单

| 阶段 | 新增文件 | 修改文件 | 可删除代码 |
|------|---------|---------|-----------|
| F1 | `components/agent/tool-badge.tsx` | `lib/api.ts`(ToolInfo→ToolMeta) | 旧 ToolInfo 类型 |
| F2 | `lib/types/messages.ts`, `lib/types/events.ts`, `hooks/useAgentStream.ts` | `lib/api.ts`(新增事件处理) | — |
| F3 | `components/agent/tool-call-card.tsx`, `components/agent/streaming-text.tsx`, `components/agent/execution-timeline.tsx` | `agent/page.tsx`(使用新组件) | 内联步骤渲染代码 |
| F4 | `lib/types/agent.ts`, `components/agent/agent-tree.tsx` | `lib/api.ts`(新增 API) | — |
| F5 | `components/agent/compact-indicator.tsx` | — | — |
| F6 | — | `qa/page.tsx`(改用 useAgentStream) | ~140 行内联 SSE 解析代码 |
| F7 | — | `decks/page.tsx`(增强编辑器) | — |

### 3.4 前端兼容性策略

| 场景 | 策略 |
|------|------|
| 后端仍使用 Planner 模式 | `useAgentStream` 的 Reducer 同时处理旧事件（step_start/step_complete）和新事件（tool_use/tool_result），`ExecutionTimeline` 自动选择渲染模式 |
| QA 后端尚未迁移到 Agent Session | QA 页面保留 `api.graph.qaStream()` 调用作为 fallback，通过 feature flag 切换 |
| 旧版 ToolInfo API 返回 | `ToolMeta` 类型所有新增字段设为 optional，前端优雅降级（无 category 时不显示分类标签） |

---

## 第四部分：总结

### 全栈变更清单

#### 后端变更

| 阶段 | 新增文件 | 修改文件 | 可删除文件 |
|------|---------|---------|-----------|
| 1. 工具注册制 | `tool.go`, `registry.go`, `tools/*.go`×24, `tools/register.go` | `executor.go`(内部改用 registry) | 无 |
| 2. LLM 增强 | `messages.go` | `types.go`(新增接口), `router.go`(新增 adapter) | 无 |
| 3. Engine 拆分 | `loop.go`, `session_mgr.go`, `dispatcher.go` | `engine.go`(大幅瘦身至~100行) | 无 |
| 4. 中间件系统 | `middleware.go`, `middlewares/*.go`×6 | `dispatcher.go` | 无 |
| 5. 子 Agent | `agent.go`, `taskboard.go`, `tools/spawn_agent.go` | `engine.go`, `models/` | `orchestrator.go`(可选) |
| 6. 上下文压缩 | `compact.go` | `context_manager.go` | 无 |
| 7. 后端 API | — | `handler.go`, `router.go` | 无 |

#### 前端变更

| 阶段 | 新增文件 | 修改文件 | 可删除代码 |
|------|---------|---------|-----------|
| F1. 工具元数据 | `components/agent/tool-badge.tsx` | `lib/api.ts`(ToolInfo→ToolMeta) | 旧 ToolInfo 类型 |
| F2. 统一事件模型 | `lib/types/messages.ts`, `lib/types/events.ts`, `hooks/useAgentStream.ts` | `lib/api.ts` | — |
| F3. 执行可视化 | `components/agent/tool-call-card.tsx`, `streaming-text.tsx`, `execution-timeline.tsx` | `agent/page.tsx` | 内联步骤渲染 |
| F4. Agent 树 | `lib/types/agent.ts`, `components/agent/agent-tree.tsx` | `lib/api.ts` | — |
| F5. 压缩可视化 | `components/agent/compact-indicator.tsx` | — | — |
| F6. QA 统一 | — | `qa/page.tsx`(改用 useAgentStream) | ~140 行 SSE 代码 |
| F7. Deck 增强 | — | `decks/page.tsx` | — |

### 前后端对齐矩阵

| 后端阶段 | 前端阶段 | 对齐要点 |
|---------|---------|---------|
| 1. Tool Registry | F1. 工具元数据 | `ToolMeta` 类型匹配后端 `Tool` 接口（category, isReadOnly, isConcurrencySafe） |
| 2. ChatCompletionProvider | F2. 统一事件模型 | `ContentBlock`、`AgentMessage` 类型匹配后端消息模型；新增 `tool_use`/`tool_result`/`text_delta` 事件 |
| 3. Engine 拆分 + AgentLoop | F3. 执行可视化 | `ExecutionTimeline` 自动识别 Planner 模式 vs 原生 tool_use 模式 |
| 4. 中间件系统 | F7. Deck 增强 | 中间件配置可通过前端管理（满足"前端可配置"原则） |
| 5. 子 Agent | F4. Agent 树 | `AgentNode` 类型 + `agent_spawn`/`agent_done` 事件 + 树形可视化 |
| 6. 上下文压缩 | F5. 压缩可视化 | `context_compact` 事件 + 压缩指示器 |
| 7. 后端 API 增强 | F6. QA 统一 | QA 迁移到 Agent Session 统一入口，消除双协议 |

### 兼容性保证

| 维度 | 策略 |
|------|------|
| HTTP API | 现有端点不变，新端点为增量添加 |
| SSE 事件 | 现有事件类型保留，新类型增量添加；`useAgentStream` Reducer 同时处理新旧事件 |
| 数据库 | 不修改现有表结构，仅可能新增 nullable 字段 |
| LLM Provider | 旧 `CompletionProvider` 接口保留，`ChatCompletionProvider` 为扩展 |
| 工具 | 旧 `ToolExecutor` 接口保留，内部改用 Registry；前端 `ToolMeta` 新增字段均 optional |
| QA 页面 | 保留 `api.graph.qaStream()` 作为 fallback，通过 feature flag 切换到统一 Agent 流 |

### 回滚方案

每阶段独立可回滚：
- 后端阶段 1-2：旧接口保留不删除，新旧可共存
- 后端阶段 3：Engine 旧方法标记 deprecated 但不立即删除
- 后端阶段 4-7：纯增量添加，不删除现有功能，回滚 = 不部署
- 前端阶段 F1-F7：所有新增字段 optional，组件通过模式自动切换兼容新旧后端

### 核心设计理念

从 Claude Code 架构中提炼的 4 个关键洞察：

1. **LLM 本身就是最好的 Planner** — 原生 tool_use 已包含规划能力，额外的 Planner 调用是浪费
2. **循环不关心工具数量** — Agent Loop 只关心 `stop_reason`，工具增减不影响循环代码
3. **子 Agent 是一种工具** — 不需要硬编码的 Orchestrator，`spawn_agent` 作为普通工具由 LLM 自主决策
4. **横切关注点用中间件** — 超时、重试、metrics、事件广播应该是可插拔的，不是硬编码在执行方法中

前端配套理念：

5. **统一事件流** — Agent 和 QA 不应该是两套 SSE 协议，统一为 Agent Session 流后，QA 自动获得所有 Agent 新能力
6. **Hook 提取消除重复** — `useAgentStream` 统一处理 SSE 解析 + 状态管理，消除两个页面 ~220 行重复代码
7. **自动模式切换** — 组件根据事件类型自动选择 Planner 模式或原生 tool_use 模式渲染，无需手动配置
