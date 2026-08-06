# Agent 框架演进架构方案

> **版本**: v1.0
> **日期**: 2026-03-30
> **状态**: 设计草案
> **参考**: Anthropic Engineering Blog 全部 21 篇文章（2024-2026）

---

## 一、背景与动机

### 1.1 当前架构现状

当前 Agent 框架是一个 ReAct (Reasoning + Acting) 引擎，核心组件：

```
Engine → Planner(LLM 决策) → Executor(Neo4j 工具) → Synthesizer(LLM 报告) → Broadcaster(SSE 推送)
```

支持三种执行模式：

| 模式 | 决策方式 | 适用场景 |
|------|----------|----------|
| Strategy | 固定步骤链，无 LLM 决策 | 预定义分析（架构审查、安全扫描等） |
| FreeForm | LLM Planner 逐步决策 | 开放式探索 |
| CardDeck | 模板变量扩展 + 上下文累积 | 可配置分析模板 |

### 1.2 核心差距（对标 Anthropic 最佳实践）

| 维度 | 当前状态 | 目标状态 | 差距等级 |
|------|----------|----------|----------|
| 工具调用 | 串行执行 | 并行 + 按需加载 | 🔴 高 |
| 上下文管理 | 字符级截断 | 语义 Compaction + 持久记忆 | 🔴 高 |
| 多 Agent | 不支持 | Orchestrator-Worker 模式 | 🔴 高 |
| Think Tool | 无 | 独立思考步骤 | 🟡 中 |
| 工具设计 | 无校验、无命名空间 | Schema 校验 + 命名空间 + token 效率 | 🟡 中 |
| 评估体系 | 无 | 评估驱动开发 | 🟡 中 |
| 错误处理 | 字符串匹配 | 结构化错误类型 | 🟢 低 |
| 安全沙盒 | 未集成 | OS 级隔离 + 权限分层 | 🟢 低 |

### 1.3 重构策略：渐进演进

**结论：不推翻重构，在现有骨架上分阶段增强。**

理由：
- Planner / Executor / Synthesizer 三层分离是正确的架构骨架
- 与 Anthropic 推荐的 Agent 模式兼容
- 核心问题在能力缺口而非架构方向

---

## 二、目标架构

### 2.1 架构全景

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              消费层                                          │
│  Web UI (Next.js)  │  CLI  │  MCP Client (Claude Code / Cursor)            │
├─────────────────────────────────────────────────────────────────────────────┤
│                           API Gateway                                       │
│  REST API (Gin)  │  SSE Event Stream  │  MCP Server (stdio/SSE)            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    Orchestration Layer (新增)                        │    │
│  │                                                                     │    │
│  │  ┌──────────┐  ┌──────────────┐  ┌────────────────┐               │    │
│  │  │ Router   │  │ Orchestrator │  │ Session Relay  │               │    │
│  │  │ (分发器)  │  │ (编排器)      │  │ (会话接力)     │               │    │
│  │  └──────────┘  └──────────────┘  └────────────────┘               │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    Agent Core (演进)                                 │    │
│  │                                                                     │    │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │    │
│  │  │ Engine   │  │ Planner  │  │Synthesizer│  │ Context Manager │  │    │
│  │  │ (引擎)   │  │ (规划器)  │  │ (合成器)  │  │ (上下文管理器)    │  │    │
│  │  └──────────┘  └──────────┘  └──────────┘  └──────────────────┘  │    │
│  │                                                                     │    │
│  │  ┌──────────┐  ┌──────────────┐  ┌──────────────────────────┐    │    │
│  │  │ Executor │  │ Tool Registry│  │ Evaluator (新增)          │    │    │
│  │  │ (执行器)  │  │ (工具注册表)  │  │ (评估器)                 │    │    │
│  │  └──────────┘  └──────────────┘  └──────────────────────────┘    │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    Infrastructure Layer                              │    │
│  │  Neo4j │ PostgreSQL │ S3/MinIO │ LLM Provider │ Prometheus         │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 与现有架构的映射

| 现有组件 | 演进方向 | 变更程度 |
|----------|----------|----------|
| `Engine` | 增加并行调度、Think Tool 支持 | 中等修改 |
| `Planner` | Schema 扩展（parallel actions、think） | 小修改 |
| `Executor` | 提取 ToolRegistry + Schema 校验 | 中等重构 |
| `Synthesizer` | 接入 Evaluator 反馈循环 | 小修改 |
| `Broadcaster` | 增加背压机制 | 小修改 |
| `SessionStore` | 增加跨 Session 接力字段 | 小修改 |
| **新增** `ContextManager` | 语义 Compaction + 持久记忆 | 全新组件 |
| **新增** `Orchestrator` | 多 Agent 编排 | 全新组件 |
| **新增** `Router` | 输入分类分发 | 全新组件 |
| **新增** `Evaluator` | 输出质量评估 | 全新组件 |
| **新增** `SessionRelay` | 跨 Session 状态接力 | 全新组件 |

---

## 三、分阶段实施方案

### Phase 1：加固基础（第 1-2 周）

> 目标：在不改变架构的前提下，修复已知反模式，提升单 Agent 质量。

#### 1.1 引入 Think Tool

**设计**：

```go
// Planner 返回的 action schema 扩展
type PlannerAction struct {
    Done      bool              `json:"done"`
    Think     string            `json:"think,omitempty"`     // 新增：思考内容
    ToolName  string            `json:"tool_name,omitempty"`
    ToolArgs  map[string]any    `json:"tool_args,omitempty"`
    Reasoning string            `json:"reasoning"`
}
```

**执行逻辑**：

```
Planner 返回 action
  ├── action.Done == true → 进入 Synthesis
  ├── action.Think != "" → 记录思考步骤（StepType="think"），不调用工具，继续下一轮
  └── action.ToolName != "" → 执行工具调用
```

**变更文件**：
- `pkg/agent/types.go`：扩展 `PlannerAction`
- `pkg/agent/engine.go`：`executeFreeForm` 循环中增加 think 分支
- `pkg/agent/planner.go`：system prompt 中增加 think 能力说明

**Planner Prompt 增补**（参考 Anthropic Think Tool 文章）：

```
你可以在任何时候选择"思考"而非调用工具。当你需要：
- 分析前几步工具返回的结果是否足够
- 评估当前方向是否正确，是否需要调整策略
- 在复杂决策前整理已知信息和推理链

返回 {"think": "你的思考内容...", "reasoning": "为什么需要暂停思考"}
```

**预期收益**：复杂分析场景中减少无效工具调用，提升最终报告质量。Anthropic 的 τ-Bench 测试显示此模式可提升 57%。

#### 1.2 结构化错误类型

**设计**：

```go
// pkg/agent/errors.go（新建）

// AgentError 是所有 Agent 错误的基础接口
type AgentError interface {
    error
    IsTransient() bool  // 是否为瞬时错误（可重试）
    Category() string   // 错误分类：tool_execution, planning, synthesis, timeout, cancelled
}

// ToolExecutionError 工具执行错误
type ToolExecutionError struct {
    ToolName string
    Cause    error
    Transient bool
}

func (e *ToolExecutionError) IsTransient() bool { return e.Transient }
func (e *ToolExecutionError) Category() string  { return "tool_execution" }

// PlanningError 规划错误
type PlanningError struct {
    Cause error
    Raw   string // LLM 原始输出（用于调试）
}

// TimeoutError 超时错误
type TimeoutError struct {
    Phase    string        // "step" | "session"
    Elapsed  time.Duration
    Limit    time.Duration
}
```

**变更文件**：
- 新建 `pkg/agent/errors.go`
- `pkg/agent/engine.go`：替换 `isTransientError()` 中的字符串匹配
- `pkg/agent/executor.go`：工具执行失败时包装为 `ToolExecutionError`

#### 1.3 工具参数 Schema 校验

**设计**：

```go
// pkg/agent/tool_registry.go（从 executor.go 提取）

type ToolParam struct {
    Name        string   `json:"name"`
    Type        string   `json:"type"`       // "string" | "int" | "[]string" | "bool"
    Required    bool     `json:"required"`
    Default     any      `json:"default,omitempty"`
    Description string   `json:"description"`
    Enum        []string `json:"enum,omitempty"` // 可选：枚举约束
}

// ValidateArgs 校验工具参数，返回规范化后的参数和校验错误
func (t *ToolInfo) ValidateArgs(args map[string]any) (map[string]any, error) {
    normalized := make(map[string]any)
    var errs []string

    for _, p := range t.Params {
        val, exists := args[p.Name]
        if !exists || val == nil {
            if p.Required {
                errs = append(errs, fmt.Sprintf("缺少必填参数 '%s': %s", p.Name, p.Description))
                continue
            }
            if p.Default != nil {
                normalized[p.Name] = p.Default
            }
            continue
        }
        // 类型校验与转换...
        normalized[p.Name] = val
    }

    if len(errs) > 0 {
        return nil, &ToolValidationError{
            ToolName: t.Name,
            Errors:   errs,
            Hint:     t.formatUsageHint(), // 返回正确用法提示，帮助 LLM 自纠
        }
    }
    return normalized, nil
}
```

**关键设计决策**：校验错误返回**可操作的提示信息**而非通用报错，让 Planner 能够自纠。参考 *Writing Tools for Agents*：

> "Replace opaque error codes with actionable feedback... communicate specific parameter requirements that help agents correct mistakes."

**变更文件**：
- 新建 `pkg/agent/tool_registry.go`：提取工具注册表和校验逻辑
- `pkg/agent/executor.go`：Execute 前调用 ValidateArgs
- `pkg/agent/types.go`：ToolParam 增加 Type/Default/Enum 字段

#### 1.4 Broadcaster 背压机制

**设计**：

```go
// 替换静默丢弃为有损降级 + 日志

func (b *Broadcaster) emit(sessionID uuid.UUID, event Event) {
    b.mu.RLock()
    defer b.mu.RUnlock()

    subs, ok := b.subscribers[sessionID]
    if !ok {
        return
    }

    for _, ch := range subs {
        select {
        case ch <- event:
        default:
            // 有损降级：丢弃最旧事件，腾出空间
            select {
            case <-ch: // 丢弃队首
                ch <- event
            default:
                // channel 已关闭或异常
            }
            b.dropCounter.WithLabelValues(sessionID.String()).Inc()
            log.Warn().Str("session_id", sessionID.String()).Msg("event dropped for slow subscriber")
        }
    }
}
```

**变更文件**：
- `pkg/agent/broadcaster.go`：替换静默丢弃逻辑

---

### Phase 2：上下文工程（第 3-4 周）

> 目标：从字符截断升级到语义级上下文管理，这是影响 Agent 质量的最关键改进。

#### 2.1 ContextManager 组件

**设计**：

```go
// pkg/agent/context_manager.go（新建）

// ContextManager 负责管理 Agent 的上下文窗口
type ContextManager struct {
    llm           LLMProvider
    maxTokens     int    // 上下文窗口预算（默认 100k）
    compactAt     float64 // 达到此比例时触发 Compaction（默认 0.7）
    currentTokens int
}

// CompactHistory 对步骤历史做语义压缩
// 保留：关键发现、决策点、错误信息
// 丢弃：冗余的中间数据、重复的结构信息
func (cm *ContextManager) CompactHistory(steps []StepRecord) (string, error) {
    // 1. 估算当前 token 用量
    // 2. 如未达阈值，返回完整历史
    // 3. 达到阈值：调用 LLM 做摘要压缩
    //    - 保留最近 3 步完整内容（最新信息最重要）
    //    - 之前的步骤做语义摘要
    //    - 摘要中标注"以下信息已压缩，如需详情可重新查询"
}

// BuildPlannerContext 构建 Planner 的上下文
func (cm *ContextManager) BuildPlannerContext(
    goal string,
    steps []StepRecord,
    toolInfos []ToolInfo,
) (*PlannerContext, error) {
    // 1. 系统提示（固定）
    // 2. 工具描述（按需加载 or 全量）
    // 3. 步骤历史（Compacted）
    // 4. Token 预算元信息
}

// BuildSynthesizerContext 构建 Synthesizer 的上下文
func (cm *ContextManager) BuildSynthesizerContext(
    steps []StepRecord,
    strategyPrompt string,
) (*SynthesizerContext, error)
```

**Compaction 策略（参考 Anthropic Context Engineering 文章）**：

```
步骤历史 Compaction 规则：
┌────────────────────────────────────┐
│  最近 3 步：保留完整输出            │  ← 最高优先级
│  第 4-10 步：保留 关键发现 + 结论   │  ← 语义摘要
│  第 10 步以前：保留 一句话摘要       │  ← 高度压缩
│  失败步骤：始终保留错误信息          │  ← 用于避免重复错误
└────────────────────────────────────┘
```

**变更文件**：
- 新建 `pkg/agent/context_manager.go`
- `pkg/agent/planner.go`：委托 ContextManager 构建上下文
- `pkg/agent/synthesizer.go`：委托 ContextManager 构建上下文
- 删除 planner.go / synthesizer.go 中的硬编码截断逻辑

#### 2.2 Token Budget 管控

**设计**：

```go
// 集成到 ContextManager

type TokenBudget struct {
    SessionLimit     int // 会话级 token 上限（默认 500k）
    PromptConsumed   int // 已消耗 prompt tokens
    CompletionConsumed int // 已消耗 completion tokens
}

func (cm *ContextManager) CheckBudget(budget *TokenBudget) BudgetAction {
    total := budget.PromptConsumed + budget.CompletionConsumed
    ratio := float64(total) / float64(budget.SessionLimit)

    switch {
    case ratio >= 1.0:
        return BudgetExceeded    // 立即 Synthesize
    case ratio >= 0.8:
        return BudgetCritical    // 限制工具调用次数，优先 Synthesize
    case ratio >= 0.6:
        return BudgetWarning     // 触发 Compaction
    default:
        return BudgetOK
    }
}
```

**Engine 集成**：

```
每轮循环前：
  budget = cm.CheckBudget(session.TokenBudget)
  switch budget:
    BudgetOK       → 正常执行
    BudgetWarning  → 触发 Compaction，继续
    BudgetCritical → 告知 Planner 剩余预算有限，倾向收尾
    BudgetExceeded → 跳过 Planner，直接 Synthesize
```

**变更文件**：
- `pkg/agent/context_manager.go`：增加 Budget 逻辑
- `pkg/agent/engine.go`：每轮循环前检查预算
- `internal/models/agent_session.go`：增加 `token_budget_limit` 字段
- `pkg/agent/types.go`：Config 增加 `DefaultTokenBudget`

#### 2.3 Progressive Tool Discovery（按需加载工具）

**设计**：

当注册工具超过 15 个时，不再将所有工具描述注入 Planner prompt，改为：

```go
// 元工具：搜索可用工具
type SearchToolsTool struct {
    registry *ToolRegistry
}

func (s *SearchToolsTool) Execute(args map[string]any) (string, error) {
    query := args["query"].(string)
    detail := args["detail"].(string) // "name_only" | "with_description" | "full"

    matches := s.registry.Search(query, detail)
    return formatToolList(matches), nil
}
```

**Planner Prompt 变化**：

```
当前模式：
  "可用工具：[23 个工具的完整描述，约 3000 tokens]"

演进后：
  "基础工具：[5 个高频工具的描述，约 600 tokens]
   更多工具：使用 search_tools(query) 发现其他可用工具"
```

**高频工具（始终加载）**：
- `search_entities`：搜索代码实体
- `get_entity_detail`：获取实体详情
- `list_packages`：列出包结构
- `execute_cypher`：自定义查询
- `search_tools`：发现更多工具（元工具）

**预期收益**：参考 Anthropic Advanced Tool Use，token 减少 85%（从 ~3000 tokens 降到 ~500 tokens），同时工具选择准确率从 49% 提升到 74%。

**变更文件**：
- 新建 `pkg/agent/tool_registry.go`：增加 Search 方法
- `pkg/agent/planner.go`：动态构建工具描述（高频全量 + 其余按需）
- `pkg/agent/executor.go`：注册 `search_tools` 元工具

---

### Phase 3：并行化与多 Agent（第 5-8 周）

> 目标：支持并行工具调用和多 Agent 协作，大幅提升复杂任务的效率和质量。

#### 3.1 并行工具调用

**Planner Schema 扩展**：

```go
type PlannerAction struct {
    Done      bool              `json:"done"`
    Think     string            `json:"think,omitempty"`
    // 单工具调用（向后兼容）
    ToolName  string            `json:"tool_name,omitempty"`
    ToolArgs  map[string]any    `json:"tool_args,omitempty"`
    // 并行工具调用（新增）
    Parallel  []ToolCall        `json:"parallel,omitempty"`
    Reasoning string            `json:"reasoning"`
}

type ToolCall struct {
    ToolName string         `json:"tool_name"`
    ToolArgs map[string]any `json:"tool_args"`
}
```

**Engine 执行逻辑**：

```go
func (e *Engine) executeParallelTools(ctx context.Context, calls []ToolCall) []ToolResult {
    g, ctx := errgroup.WithContext(ctx)
    results := make([]ToolResult, len(calls))

    for i, call := range calls {
        i, call := i, call
        g.Go(func() error {
            stepCtx, cancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
            defer cancel()
            output, err := e.executor.Execute(stepCtx, call.ToolName, call.ToolArgs)
            results[i] = ToolResult{
                ToolName: call.ToolName,
                Output:   output,
                Error:    err,
            }
            return nil // 不中断其他并行调用
        })
    }

    g.Wait()
    return results
}
```

**Planner Prompt 增补**：

```
当多个工具调用之间没有数据依赖时，你可以并行调用：
{
  "parallel": [
    {"tool_name": "get_callers", "tool_args": {"entity_id": "..."}},
    {"tool_name": "get_callees", "tool_args": {"entity_id": "..."}}
  ],
  "reasoning": "调用者和被调用者查询相互独立，可以并行执行"
}
```

**变更文件**：
- `pkg/agent/types.go`：PlannerAction 增加 Parallel 字段
- `pkg/agent/engine.go`：增加 `executeParallelTools`，executeFreeForm 中处理并行分支
- `pkg/agent/planner.go`：prompt 增加并行调用说明

#### 3.2 Orchestrator-Worker 模式

**架构设计**：

```
┌──────────────────────────────────────────────────────┐
│                 Orchestrator (Lead Agent)              │
│                                                        │
│  1. 接收用户目标                                        │
│  2. 分解为子任务                                        │
│  3. 分配给 Worker Agent                                │
│  4. 收集结果、判断是否需要追加研究                       │
│  5. 合成最终报告                                        │
├──────────────────────────────────────────────────────┤
│          │              │              │               │
│  ┌───────┴───┐  ┌───────┴───┐  ┌───────┴───┐         │
│  │ Worker A  │  │ Worker B  │  │ Worker C  │  ...    │
│  │ 架构分析   │  │ 安全扫描   │  │ 性能审计   │         │
│  │ 独立 Session│ │ 独立 Session│ │ 独立 Session│        │
│  │ 独立上下文  │  │ 独立上下文  │  │ 独立上下文  │         │
│  └───────────┘  └───────────┘  └───────────┘         │
│          │              │              │               │
│          └──────── 精炼摘要（1000-2000 tokens）────────┘ │
└──────────────────────────────────────────────────────┘
```

**核心接口**：

```go
// pkg/agent/orchestrator.go（新建）

type Orchestrator struct {
    engine       *Engine
    llm          LLMProvider
    sessionStore SessionStore
}

// SubTask 由 Orchestrator 分解产生
type SubTask struct {
    ID          string         `json:"id"`
    Goal        string         `json:"goal"`        // 子任务目标
    ToolScope   []string       `json:"tool_scope"`   // 允许使用的工具子集
    MaxSteps    int            `json:"max_steps"`    // 子任务步数上限
    Priority    int            `json:"priority"`     // 执行优先级
}

// OrchestrateResult 编排结果
type OrchestrateResult struct {
    SubResults []SubTaskResult `json:"sub_results"`
    Synthesis  string          `json:"synthesis"` // 聚合后的最终报告
}

func (o *Orchestrator) Run(ctx context.Context, req OrchestrateRequest) (*OrchestrateResult, error) {
    // 1. 调用 LLM 分解任务
    subTasks := o.decompose(ctx, req.Goal, req.ProjectID)

    // 2. 并行执行子任务（每个子任务是一个独立 Session）
    g, ctx := errgroup.WithContext(ctx)
    results := make([]SubTaskResult, len(subTasks))

    for i, task := range subTasks {
        i, task := i, task
        g.Go(func() error {
            // 创建子 Session，工具范围受限
            subReq := ExecuteRequest{
                ProjectID:     req.ProjectID,
                Goal:          task.Goal,
                ExecutionMode: "freeform",
                AllowedTools:  task.ToolScope,
                MaxSteps:      task.MaxSteps,
            }
            result, err := o.engine.Execute(ctx, subReq)
            results[i] = SubTaskResult{
                TaskID:  task.ID,
                Summary: o.extractSummary(result), // 精炼为 1000-2000 tokens
                Error:   err,
            }
            return nil
        })
    }
    g.Wait()

    // 3. 判断是否需要追加研究（参考 Multi-Agent Research System）
    if o.needsMoreResearch(ctx, results) {
        additionalTasks := o.planAdditionalResearch(ctx, results)
        // 执行追加研究...
    }

    // 4. 合成最终报告
    synthesis := o.synthesize(ctx, req.Goal, results)
    return &OrchestrateResult{SubResults: results, Synthesis: synthesis}, nil
}
```

**与现有系统的集成**：

```go
// pkg/api/router.go 中注册新端点
// POST /api/v1/agent/orchestrate
agentGroup.POST("/orchestrate", agentHandler.Orchestrate)
```

**前端展示**：Orchestrator 执行时，前端展示多个子任务卡片并行进展，每个卡片对应一个 Worker Session。

**变更文件**：
- 新建 `pkg/agent/orchestrator.go`
- `pkg/agent/engine.go`：Execute 方法支持接收 AllowedTools 参数
- `pkg/api/observability/handler.go`：增加 orchestrate 端点
- 前端：增加多 Agent 进度面板

#### 3.3 Evaluator-Optimizer 循环

**设计**：

```go
// pkg/agent/evaluator.go（新建）

type Evaluator struct {
    llm LLMProvider
}

type EvalResult struct {
    Score      float64           `json:"score"`       // 0-1
    Passed     bool              `json:"passed"`      // 是否达标
    Dimensions map[string]float64 `json:"dimensions"` // 分维度评分
    Feedback   string            `json:"feedback"`    // 改进建议
}

// Evaluate 评估 Synthesizer 产出的报告质量
func (e *Evaluator) Evaluate(ctx context.Context, req EvalRequest) (*EvalResult, error) {
    // 评估维度（参考 Harness Design 文章）：
    // 1. 完整性：是否覆盖所有分析目标
    // 2. 准确性：结论是否有工具输出支撑
    // 3. 可操作性：建议是否具体可执行
    // 4. 结构性：报告结构是否清晰
}
```

**Engine 集成**：

```
Synthesis 完成后：
  result = synthesizer.Synthesize(steps)
  eval = evaluator.Evaluate(result, goal, steps)

  if eval.Passed:
    return result
  else:
    // 最多重试 2 次
    result = synthesizer.SynthesizeWithFeedback(steps, eval.Feedback)
    eval = evaluator.Evaluate(result, goal, steps)
    ...
```

**关键设计原则**（参考 Anthropic Harness Design）：
> "Tuning a standalone evaluator to be skeptical turns out to be far more tractable than making a generator critical of its own work."

分离评估器和生成器，因为 Agent 对自身产出天然倾向乐观评价。

**变更文件**：
- 新建 `pkg/agent/evaluator.go`
- `pkg/agent/engine.go`：Synthesis 后增加评估循环
- `pkg/agent/synthesizer.go`：增加 `SynthesizeWithFeedback` 方法
- `pkg/agent/types.go`：Config 增加 `EnableEvaluation` / `EvalThreshold`

---

### Phase 4：长时任务与会话接力（第 9-10 周）

> 目标：支持跨越多个 Session 的长时分析任务。

#### 4.1 Session Relay（会话接力）

**数据模型扩展**：

```go
// internal/models/agent_session.go 新增字段

type AgentSession struct {
    // ... 现有字段 ...

    // Session Relay 字段
    ParentSessionID *uuid.UUID `gorm:"type:uuid;index" json:"parent_session_id,omitempty"`
    RelayChainID    *uuid.UUID `gorm:"type:uuid;index" json:"relay_chain_id,omitempty"` // 同一接力链的标识
    RelaySequence   int        `gorm:"default:0" json:"relay_sequence"`                  // 接力链中的顺序号
    ProgressSummary string     `gorm:"type:text" json:"progress_summary,omitempty"`      // 交接摘要
}
```

**接力机制**：

```go
// pkg/agent/session_relay.go（新建）

type SessionRelay struct {
    engine       *Engine
    sessionStore SessionStore
    llm          LLMProvider
}

// Handoff 当前 Session 接力到新 Session
func (r *SessionRelay) Handoff(ctx context.Context, currentSessionID uuid.UUID) (*AgentSession, error) {
    // 1. 获取当前 Session 及其所有步骤
    session, steps := r.sessionStore.GetSessionWithSteps(currentSessionID)

    // 2. 生成交接摘要（参考 Effective Harnesses）
    //    - 已完成的分析项
    //    - 关键发现
    //    - 未完成的任务和原因
    //    - 下一步建议
    summary := r.generateHandoffSummary(ctx, session, steps)

    // 3. 创建新 Session，继承目标和上下文
    newSession := &AgentSession{
        ProjectID:       session.ProjectID,
        Goal:            session.Goal,
        ParentSessionID: &currentSessionID,
        RelayChainID:    session.RelayChainID, // 或创建新链
        RelaySequence:   session.RelaySequence + 1,
        ProgressSummary: summary,
    }

    return r.sessionStore.Create(newSession)
}
```

**Planner 上下文注入**：

```
新 Session 的 Planner 收到的上下文：

"你是一个代码分析 Agent 的接力会话（第 N 棒）。

## 前序工作摘要
{progress_summary}

## 当前目标
{goal}

## 注意事项
- 不要重复前序会话已完成的分析
- 优先处理前序会话标记为"未完成"的项目
- 如果需要验证前序结论，可以有针对性地重新查询
"
```

#### 4.2 自动接力触发

```
Engine 执行循环中：

每轮结束后检查：
  if 已达 MaxSteps * 0.8 且 Planner 判断任务未完成:
    提前触发 Handoff
    当前 Session 标记为 "relayed"
    新 Session 自动启动
```

**变更文件**：
- `internal/models/agent_session.go`：增加接力字段
- 新建 `pkg/agent/session_relay.go`
- `pkg/agent/engine.go`：增加接力检查逻辑
- `pkg/agent/planner.go`：接力 Session 的上下文构建
- 前端：Session 列表展示接力链关系

---

### Phase 5：评估体系建设（第 11-12 周）

> 目标：建立评估驱动开发（Eval-Driven Development）体系。

#### 5.1 评估框架

**目录结构**：

```
tests/
├── agent_evals/
│   ├── framework.go          # 评估框架核心
│   ├── graders/
│   │   ├── code_grader.go    # 代码级 Grader（结构验证、关键断言）
│   │   └── llm_grader.go     # LLM Grader（语义质量评估）
│   ├── tasks/
│   │   ├── architecture_review/
│   │   │   ├── task_001.json  # 输入：项目 + 目标
│   │   │   └── expect_001.json # 期望：关键发现、覆盖范围
│   │   ├── security_scan/
│   │   ├── impact_analysis/
│   │   └── freeform_exploration/
│   └── results/
│       └── 2026-03-30/        # 按日期存放评估结果
```

**核心接口**：

```go
// tests/agent_evals/framework.go

type EvalTask struct {
    ID          string         `json:"id"`
    Name        string         `json:"name"`
    ProjectID   string         `json:"project_id"`
    Goal        string         `json:"goal"`
    Mode        string         `json:"mode"`          // strategy | freeform
    Strategy    string         `json:"strategy,omitempty"`
    Graders     []GraderConfig `json:"graders"`
    MaxTrials   int            `json:"max_trials"`    // 运行次数（计算 pass@k）
}

type GraderConfig struct {
    Type       string         `json:"type"`   // "code" | "llm" | "hybrid"
    Assertions []Assertion    `json:"assertions"`
}

type Assertion struct {
    Check       string `json:"check"`       // "contains_finding" | "covers_packages" | "report_structure"
    Expected    any    `json:"expected"`
    Weight      float64 `json:"weight"`      // 在总分中的权重
}

type EvalResult struct {
    TaskID     string    `json:"task_id"`
    TrialID    int       `json:"trial_id"`
    Passed     bool      `json:"passed"`
    Score      float64   `json:"score"`
    Transcript []Step    `json:"transcript"` // 完整执行轨迹
    Duration   time.Duration
    TokensUsed int
}

// 关键指标（参考 Demystifying Evals）
type EvalMetrics struct {
    PassAtK  map[int]float64  // pass@1, pass@3, pass@5
    PassExpK map[int]float64  // pass^1, pass^3, pass^5
    AvgScore float64
    AvgSteps float64
    AvgTokens float64
    AvgDuration time.Duration
}
```

#### 5.2 初始评估任务集（20-50 个）

参考 Anthropic 建议：从真实失败场景和手动测试中提取。

| 类别 | 数量 | 示例 |
|------|------|------|
| 架构审查 | 8 | 识别循环依赖、耦合度热点、死代码 |
| 安全扫描 | 6 | 发现并发问题、写冲突、goroutine 泄漏 |
| 影响分析 | 8 | 修改某函数后的影响范围分析 |
| 自由探索 | 10 | "这个项目的核心架构是什么？" |
| 边界场景 | 8 | 空项目、超大项目、不存在的实体 |
| 回归用例 | 10 | 历史 bug 转化的评估用例 |

#### 5.3 CI 集成

```yaml
# .github/workflows/agent-eval.yml
name: Agent Evaluation
on:
  pull_request:
    paths:
      - 'pkg/agent/**'
  schedule:
    - cron: '0 2 * * 1'  # 每周一凌晨 2 点

jobs:
  eval:
    runs-on: ubuntu-latest
    services:
      neo4j: ...
      postgres: ...
    steps:
      - name: Run Agent Evals
        run: go test ./tests/agent_evals/... -v -timeout 30m
      - name: Check Regression
        run: |
          # 对比上次基准，pass@1 不能下降超过 5%
          go run ./tests/agent_evals/compare.go --baseline latest --threshold 0.05
```

---

## 四、实施优先级与依赖关系

```
Phase 1（加固基础）
  ├── 1.1 Think Tool ──────────────────────────── 无依赖
  ├── 1.2 结构化错误 ──────────────────────────── 无依赖
  ├── 1.3 工具参数校验 ────────────────────────── 无依赖
  └── 1.4 Broadcaster 背压 ────────────────────── 无依赖
       │
Phase 2（上下文工程）
  ├── 2.1 ContextManager ──────────────────────── 依赖 1.2（错误类型）
  ├── 2.2 Token Budget ────────────────────────── 依赖 2.1
  └── 2.3 Progressive Tool Discovery ──────────── 依赖 1.3（ToolRegistry）
       │
Phase 3（并行化与多 Agent）
  ├── 3.1 并行工具调用 ────────────────────────── 依赖 2.1（上下文管理）
  ├── 3.2 Orchestrator-Worker ─────────────────── 依赖 3.1
  └── 3.3 Evaluator-Optimizer ─────────────────── 依赖 2.1
       │
Phase 4（长时任务）
  ├── 4.1 Session Relay ───────────────────────── 依赖 2.1（Compaction）
  └── 4.2 自动接力触发 ────────────────────────── 依赖 4.1
       │
Phase 5（评估体系）
  ├── 5.1 评估框架 ────────────────────────────── 依赖 1.2（错误类型）
  ├── 5.2 初始任务集 ──────────────────────────── 依赖 5.1
  └── 5.3 CI 集成 ─────────────────────────────── 依赖 5.2
```

**关键路径**：Phase 1 → Phase 2 → Phase 3（并行化是价值最高的能力提升）

**可并行推进**：
- Phase 1 的 4 个子任务可以完全并行
- Phase 5（评估框架）可以从 Phase 2 开始并行建设
- Phase 4（Session Relay）可以在 Phase 3 期间并行开发

---

## 五、风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Compaction 摘要质量不稳定 | LLM 可能丢失关键信息 | 分层压缩 + 最近 N 步保留完整 + 定期人工检查 |
| 并行工具调用增加 Neo4j 压力 | 查询超时增多 | 并行度上限（默认 3）+ 连接池配置 + 查询超时 |
| Orchestrator 子任务分解质量 | 子任务重叠或遗漏 | 参考 Multi-Agent Research 的经验：明确划分时间/范围/维度 |
| 评估体系维护成本 | 评估用例过时 | 评估用例随功能变更同步更新 + 定期 review |
| Token 成本大幅上升 | Compaction / Evaluator / Orchestrator 都消耗额外 LLM 调用 | Token 预算管控 + 按需启用（简单任务不走 Orchestrator） |

---

## 六、成功指标

| 指标 | 当前基线 | Phase 2 目标 | Phase 3 目标 |
|------|----------|-------------|-------------|
| 单次分析 token 消耗 | ~50k | ~30k（-40%） | ~25k（-50%） |
| 复杂分析完成率 | 估计 60% | 75% | 90% |
| 平均分析耗时 | ~3 min | ~2 min | ~1.5 min（并行加速） |
| 工具选择准确率 | 未度量 | 评估框架建立后度量 | >80% |
| 报告质量评分 | 未度量 | 评估框架建立后度量 | >0.8/1.0 |

---

## 七、参考来源

本方案的每个设计决策均有 Anthropic Engineering Blog 文章支撑：

| 设计决策 | 参考文章 | 核心要点 |
|----------|----------|----------|
| 渐进演进而非重构 | *Building Effective Agents* | "只在复杂度确实带来收益时才增加" |
| Think Tool | *The Think Tool* | τ-Bench 提升 57%，SWE-Bench 提升 1.6% |
| 工具参数校验 + 命名空间 | *Writing Tools for Agents* | "工具是 Agent 与确定性系统的契约" |
| 语义 Compaction | *Effective Context Engineering* | "找到最小的高信号 token 集" |
| Token Budget | *Effective Context Engineering* | "上下文膨胀导致注意力衰减" |
| Progressive Tool Discovery | *Advanced Tool Use* | Token 减少 85%，工具选择准确率 +25% |
| 并行工具调用 | *Advanced Tool Use* | "asyncio.gather() 消除中间推理传递" |
| Orchestrator-Worker | *Multi-Agent Research System* | "并行子 Agent 将复杂度时间降低 90%" |
| Evaluator 分离 | *Harness Design for Long-Running Apps* | "独立评估器比自评价更容易校准" |
| Session Relay | *Effective Harnesses* | "progress.txt + Git + Feature List 三重持久化" |
| 评估框架 | *Demystifying Evals* | "pass@k / pass^k 双指标 + 评估驱动开发" |
| 沙盒与权限分层 | *Claude Code Sandboxing / Auto Mode* | "文件系统 + 网络双隔离；权限三层分级" |
| 背压机制 | *Postmortem of Three Issues* | "检测缺口导致质量降级" |
| 错误结构化 | *Writing Tools for Agents* | "用可操作反馈替代不透明错误码" |
