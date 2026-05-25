# 现状分析

## 文档信息

- Task ID: 202604011200-agent-architecture-refactor
- 日期: 2026-04-01

## 当前架构总览

```
┌─────────────────────────────────────────────────────────┐
│  HTTP API Layer (pkg/api/agent/handler.go)              │
├─────────────────────────────────────────────────────────┤
│  Engine (orchestrates entire flow)                      │
│  ├─ Planner (LLM decision-making)                      │
│  ├─ Executor (tool invocation)                          │
│  ├─ Synthesizer (report generation)                     │
│  ├─ Evaluator (optional quality check)                  │
│  └─ Relay (cross-session continuation)                  │
├─────────────────────────────────────────────────────────┤
│  Supporting Components                                  │
│  ├─ SessionStore (database persistence)                 │
│  ├─ ContextManager (token budget & compaction)          │
│  ├─ Broadcaster (event streaming)                       │
│  └─ Strategy definitions (builtin & custom)             │
├─────────────────────────────────────────────────────────┤
│  Tool Layer (via ToolExecutor interface)                 │
│  ├─ Neo4jToolExecutor (primary, 24 tools)               │
│  └─ FilteredToolExecutor (tool restrictions)            │
├─────────────────────────────────────────────────────────┤
│  LLM Layer (via CompletionProvider interface)            │
│  ├─ Claude (via agentLLMAdapter)                        │
│  └─ DeepSeek (via agentLLMAdapter)                      │
└─────────────────────────────────────────────────────────┘
```

## 核心文件清单

| 文件 | 行数(估) | 职责 |
|------|---------|------|
| `engine.go` | ~850 | 主循环、四种执行模式、Session 管理 |
| `planner.go` | ~200 | 自定义 Planner，构造 prompt 让 LLM 决策 |
| `executor.go` | ~335 | 工具定义 + 分发（switch 语句） |
| `synthesizer.go` | ~90 | 报告合成 |
| `evaluator.go` | ~90 | 质量评估 |
| `session.go` | ~200 | 数据库持久化 |
| `session_relay.go` | ~150 | 跨 Session 接力 |
| `broadcaster.go` | ~80 | SSE 事件广播 |
| `context_manager.go` | ~120 | Token 预算 + 历史压缩 |
| `strategy.go` | ~100 | 预定义策略 |
| `types.go` | ~150 | 接口和类型定义 |
| `composite_executor.go` | ~50 | 工具组合 |
| `generation_tools.go` | ~? | 工具定义辅助 |

## 关键问题分析

### 问题 1：工具系统硬编码

**位置**：`executor.go:194-335`

当前工具通过两处硬编码定义：
1. `ListToolInfos()` — 返回 24 个 `ToolInfo` 结构体的静态列表
2. `Execute()` — 一个巨大的 `switch toolName` 语句分发调用

```go
// executor.go — 当前模式
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
    switch toolName {
    case "list_packages":
        result, err = e.client.ListPackages(ctx, projectID, getString("filter"))
    case "get_entity_detail":
        result, err = e.client.GetEntityDetail(ctx, projectID, getString("entity_id"))
    // ... 24 个 case
    }
}
```

**问题**：
- 新增工具必须同时修改 `ListToolInfos()` 和 `Execute()` 两处
- 工具没有自描述能力（权限、并发安全性、副作用等元数据）
- 无法动态注册/注销工具
- 测试困难，单个工具不可独立测试

### 问题 2：双重 LLM 调用的 ReAct 模式

**位置**：`planner.go` + `engine.go:450-623`

当前 Agent 循环需要**两次独立的 LLM 调用**才能完成一步操作：

```
每一步的 LLM 调用：
1. Planner.PlanNext() → LLM 决定用哪个工具（返回 JSON）
2. 解析 JSON → 执行工具 → 记录结果
3. 回到步骤 1

合成阶段还需要额外调用：
4. Synthesizer.Synthesize() → LLM 生成报告
```

**对比 Claude Code**：
```
每一步的 LLM 调用：
1. Claude API call（带 tools 参数）→ LLM 直接返回 tool_use block
2. 执行工具 → 将 tool_result 追加到 messages
3. 再次 API call → LLM 决定继续调用工具或返回文本

没有额外的 Planner 调用，LLM 的 tool_use 就是规划。
```

**问题**：
- 每步多消耗一次 LLM 调用（成本翻倍）
- Planner prompt 需要将工具列表和历史序列化为文本，信息密度低
- 自定义 JSON 解析容易出错（`parsePlannerResponse` 需要处理 markdown 包裹等边缘情况）
- 不能利用 LLM 提供商的原生 tool_use 优化（如 Claude 的 tool_use 有专门的训练）

### 问题 3：Engine 单体化严重

**位置**：`engine.go`（~850 行）

Engine 同时承担了：
- Session CRUD 管理（ListSessions, GetSession, CancelSession）
- Card Deck CRUD 管理（ListCardDecks, CreateCardDeck, etc.）
- 四种执行模式（executeStrategy, executeFreeForm, executeFreeFormFiltered, executeCardStrategy）
- 工具执行（executeToolStep, executeParallelTools）
- 事件广播
- Metrics 记录
- Relay 决策

**问题**：
- 违反单一职责原则
- 难以独立测试各个子系统
- 新增执行模式需要在同一个文件中添加新方法
- 大量重复的 panic recovery / timeout / metrics 样板代码

### 问题 4：CompletionProvider 接口过于简化

**位置**：`types.go:33-55`

```go
type CompletionRequest struct {
    Model        string
    SystemPrompt string
    UserPrompt   string
}
```

**问题**：
- 不支持 `messages[]` 数组格式（只有 system + user 两个 prompt）
- 不支持 `tools` 参数（LLM 原生 tool_use）
- 不支持流式输出
- 不支持 stop_reason 区分（tool_use vs end_turn vs max_tokens）
- 无法传递上下文历史

### 问题 5：上下文管理策略单一

**位置**：`context_manager.go`

当前仅支持一种压缩策略：
- 保留最近 3 步完整输出
- 旧步骤截断到 200 字符

**对比 Claude Code**：
- autoCompact — 通过 LLM 调用生成旧消息摘要
- snipCompact — 移除僵尸消息和过期标记
- contextCollapse — 重组上下文结构

### 问题 6：无子 Agent / 多 Agent 协作能力

当前 `Orchestrator` 虽然支持任务分解，但：
- 子任务共享同一个 executor（无隔离）
- 子任务不能嵌套（无 Agent 层级）
- 无 Agent 间通信机制（无 SendMessage / Task Board）
- 无法动态创建/销毁 Agent

## 数据流 / 调用链

### Free-Form 模式调用链

```
HTTP POST /api/agent/ask
  → handler.HandleAsk()
    → engine.RunAsk()
      → store.CreateSession()
      → go engine.executeFreeForm()  // 异步
        → loop:
          │  planner.PlanNext()      // LLM call #1: 规划
          │  ├─ if Done → synthesizer.Synthesize()  // LLM call #2: 合成
          │  ├─ if Think → record + continue
          │  ├─ if Parallel → executeParallelTools()
          │  └─ if ToolName → executeToolStep()
          │       → executor.Execute()  // Neo4j 查询
          │       → store.RecordStep()
          │       → events.emit()
          │  end loop
          → store.SetSuccess() / SetFailed()
          → events.emit(session_done)

SSE GET /api/agent/sessions/:id/stream
  → engine.SubscribeSession()
    → broadcaster.Subscribe()
      → chan Event
```

## 已知问题

1. `engine.go` 是 ~850 行的巨型文件，新增执行模式时难以维护
2. 工具定义和工具分发耦合在同一个 `executor.go` 文件中
3. `CompletionProvider` 接口不支持现代 LLM API 功能（tool_use, streaming）
4. 无 Hook/中间件扩展点，工具执行前后无法插入自定义逻辑
5. Session 管理代码和执行逻辑混在 Engine 中

## 可能受影响的上下游

| 模块 | 影响 |
|------|------|
| `pkg/api/agent/handler.go` | Engine 接口变化需要适配 |
| `pkg/api/router.go` | agentLLMAdapter 需要扩展 |
| `internal/models/agent_session.go` | 可能需要新增子 Agent 相关字段 |
| `internal/models/agent_step.go` | Step 类型可能扩展 |
| `web/` | 前端需要适配新事件结构和工具元数据 |
| `pkg/generation/` | CompletionProvider 接口变化 |
